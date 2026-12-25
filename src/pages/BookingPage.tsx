import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Clock,
  Film,
  Monitor,
  Moon,
  Sun,
  Sunrise,
  Sunset,
  Ticket,
} from 'lucide-react';
import {
  MAX_THEATER_CAPACITY,
  SCREEN_TYPES,
  TIME_SLOTS,
  type Inventory,
  type MovieRecord,
  type ScreenTypeId,
  type SeatDefinition,
  type ShowConfig,
  type ShowtimeInventory,
  type TicketCategory,
  type TicketPass,
  type TimeSlotId,
} from '../types/cinema';
import {
  buildShowtimeKey,
  buildTheaterSeats,
  CATEGORY_LABELS,
  formatRupees,
  formatShowDate,
  getCurrentTimePeriod,
  getDynamicSeatSections,
  getScreenType,
  getSeatPrice,
  getTimeOfDayGreeting,
  getTimeSlot,
  getUpcomingDates,
  validateSeatBookingRequest,
} from '../lib/cinemaRules';
import {
  createSeatBooking,
  loadRecentPassesLocally,
  subscribeShowtimeInventory,
} from '../lib/cinemaService';
import { SeatMap60 } from '../components/SeatMap60';

interface BookingPageProps {
  show: ShowConfig;
  inventory: Inventory;
  movies: MovieRecord[];
  initialMovieId?: string | null;
  onBookingComplete: (result: {
    bookingId: string;
    totalAmount: number;
    passes: TicketPass[];
    show: ShowConfig;
  }) => void;
  onNavigate: (path: string) => void;
}

function SlotIcon({ id, className }: { id: TimeSlotId; className?: string }) {
  if (id === 'MORNING') return <Sunrise className={className} />;
  if (id === 'AFTERNOON') return <Sun className={className} />;
  if (id === 'EVENING') return <Sunset className={className} />;
  return <Moon className={className} />;
}

export function BookingPage({
  inventory,
  movies,
  initialMovieId = null,
  onBookingComplete,
  onNavigate,
}: BookingPageProps) {
  const activeMovies = useMemo(
    () => movies.filter((m) => m.active !== false),
    [movies],
  );
  const upcomingDates = useMemo(() => getUpcomingDates(3), []);
  const currentPeriod = useMemo(() => getCurrentTimePeriod(), []);
  const greeting = useMemo(() => getTimeOfDayGreeting(), []);

  const [selectedMovieId, setSelectedMovieId] = useState<string>(
    () => initialMovieId || activeMovies[0]?.movieId || '',
  );
  const [selectedDate, setSelectedDate] = useState<string>(upcomingDates[0].dateStr);
  const [selectedScreenId, setSelectedScreenId] = useState<ScreenTypeId>('STANDARD');
  const [selectedSlotId, setSelectedSlotId] = useState<TimeSlotId>(currentPeriod);
  const [selectedSeatCodes, setSelectedSeatCodes] = useState<string[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedMovie =
    activeMovies.find((m) => m.movieId === selectedMovieId) || activeMovies[0];

  // Keep selected screen valid for the selected movie
  const availableScreens = useMemo(() => {
    if (!selectedMovie?.supportedScreens?.length) return SCREEN_TYPES;
    const filtered = SCREEN_TYPES.filter((s) =>
      selectedMovie.supportedScreens.includes(s.id),
    );
    return filtered.length > 0 ? filtered : SCREEN_TYPES;
  }, [selectedMovie]);

  useEffect(() => {
    if (!availableScreens.some((s) => s.id === selectedScreenId)) {
      setSelectedScreenId(availableScreens[0].id);
    }
  }, [availableScreens, selectedScreenId]);

  const activeScreen = getScreenType(selectedScreenId);
  const allowedSlotIds = activeScreen.allowedSlots;

  useEffect(() => {
    if (!allowedSlotIds.includes(selectedSlotId)) {
      setSelectedSlotId(allowedSlotIds[0]);
    }
  }, [allowedSlotIds, selectedSlotId]);

  const activeSlot = getTimeSlot(selectedSlotId);
  const sections = useMemo(() => getDynamicSeatSections(inventory), [inventory]);
  const allSeats = useMemo(() => buildTheaterSeats(sections), [sections]);

  const showtimeKey = selectedMovie
    ? buildShowtimeKey(selectedMovie.movieId, selectedScreenId, selectedDate, selectedSlotId)
    : 'default';

  const [showtime, setShowtime] = useState<ShowtimeInventory>({
    showtimeKey,
    movieId: selectedMovie?.movieId || 'show',
    movieTitle: selectedMovie?.title || 'Screening',
    screenId: selectedScreenId,
    showDate: selectedDate,
    timeSlot: selectedSlotId,
    showTime: activeSlot.time,
    capacity: MAX_THEATER_CAPACITY,
    bookedSeats: [],
  });

  useEffect(() => {
    if (!selectedMovie) return;
    setSelectedSeatCodes([]);
    setError(null);
    return subscribeShowtimeInventory(
      showtimeKey,
      {
        movieId: selectedMovie.movieId,
        movieTitle: selectedMovie.title,
        screenId: selectedScreenId,
        showDate: selectedDate,
        timeSlot: selectedSlotId,
        showTime: activeSlot.time,
      },
      (liveData) => {
        setShowtime(liveData);
        // Drop any seat that got booked live on another phone
        setSelectedSeatCodes((prev) =>
          prev.filter((code) => !liveData.bookedSeats.includes(code)),
        );
      },
    );
  }, [showtimeKey, selectedMovie, selectedScreenId, selectedDate, selectedSlotId, activeSlot.time]);

  const selectedSeats = useMemo(() => {
    const map = new Map(allSeats.map((s) => [s.code, s]));
    return selectedSeatCodes
      .map((c) => map.get(c))
      .filter((s): s is SeatDefinition => Boolean(s));
  }, [allSeats, selectedSeatCodes]);

  const totalAmount = useMemo(
    () => selectedSeats.reduce((sum, s) => sum + getSeatPrice(s, selectedScreenId), 0),
    [selectedSeats, selectedScreenId],
  );

  const groupedSummary = useMemo(() => {
    const counts: Record<TicketCategory, { qty: number; subtotal: number; codes: string[] }> = {
      PREMIUM_BED: { qty: 0, subtotal: 0, codes: [] },
      COUPLE_SOFA: { qty: 0, subtotal: 0, codes: [] },
      RECLINER: { qty: 0, subtotal: 0, codes: [] },
      NORMAL_CHAIR: { qty: 0, subtotal: 0, codes: [] },
    };
    for (const s of selectedSeats) {
      counts[s.category].qty += 1;
      counts[s.category].subtotal += getSeatPrice(s, selectedScreenId);
      counts[s.category].codes.push(s.code);
    }
    return counts;
  }, [selectedSeats, selectedScreenId]);

  const handleToggleSeat = (seat: SeatDefinition) => {
    setError(null);
    setSelectedSeatCodes((prev) => {
      if (prev.includes(seat.code)) {
        return prev.filter((c) => c !== seat.code);
      }
      if (prev.length >= 20) {
        setError('Maximum 20 seats per booking.');
        return prev;
      }
      return [...prev, seat.code];
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedMovie) {
      setError('Please select a movie.');
      return;
    }

    const check = validateSeatBookingRequest(showtime, allSeats, {
      customerName,
      mobile,
      selectedSeatCodes,
    });
    if (!check.valid) {
      setError(check.error);
      return;
    }

    setSubmitting(true);
    try {
      const result = await createSeatBooking({
        movie: selectedMovie,
        screenId: selectedScreenId,
        showDate: selectedDate,
        timeSlot: selectedSlotId,
        selectedSeatCodes,
        customerName,
        mobile,
        inventoryConfig: inventory,
      });
      onBookingComplete(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm booking. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const recentPasses = loadRecentPassesLocally();

  return (
    <section className="max-w-6xl mx-auto px-5 sm:px-8 py-10 lg:py-14 animate-editorial-enter">
      {/* Header */}
      <div className="max-w-2xl mb-10">
        <p className="text-xs tracking-[0.14em] uppercase text-[#8C6F47] mb-2.5">
          {greeting} · Live Box Office
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#141311] mb-2.5">
          Select your movie, screen &amp; seats
        </h1>
        <p className="text-sm text-[#63605A] tabular-nums">
          60 seats per auditorium across Premium Beds, Couple Sofas, Recliners, and Classic Chairs.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <div className="lg:col-span-8 space-y-10">
          {/* 01. Live Movies Running */}
          <div>
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-[#63605A] mb-4">
              <Film className="w-3.5 h-3.5 text-[#8C6F47]" />
              01. Live Movies Running
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {activeMovies.map((movie) => {
                const isSelected = movie.movieId === selectedMovie?.movieId;
                return (
                  <button
                    key={movie.movieId}
                    type="button"
                    onClick={() => setSelectedMovieId(movie.movieId)}
                    data-testid={`movie-option-${movie.movieId}`}
                    className={`text-left border transition-colors bg-[#FCFBF8] overflow-hidden cursor-pointer flex flex-col ${
                      isSelected
                        ? 'border-[#141311] ring-1 ring-[#141311]'
                        : 'border-[#DFD9CE] hover:border-[#8C6F47]'
                    }`}
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden bg-[#EFECE5] relative">
                      <img
                        src={movie.posterUrl}
                        alt={movie.title}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 bg-[#141311]/85 text-[#F7F5F0] text-[10px] font-medium uppercase tracking-[0.1em]">
                        {movie.rating}
                      </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="font-display text-xl font-medium text-[#141311] leading-snug mb-1">
                          {movie.title}
                        </h3>
                        <p className="text-[11px] text-[#63605A] mb-2">
                          {movie.genre} · {movie.durationMins} min
                        </p>
                      </div>
                      <p className="text-[11px] text-[#8C6F47] font-medium uppercase tracking-[0.08em]">
                        {isSelected ? 'Selected' : 'Select Movie →'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 02. Date & Time Period (Morning / Afternoon / Evening / Night) */}
          <div className="border-t border-[#DFD9CE] pt-8">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-[#63605A] mb-4">
              <Clock className="w-3.5 h-3.5 text-[#8C6F47]" />
              02. Choose Date &amp; Showtime
            </div>

            <div className="grid grid-cols-3 gap-3 mb-5">
              {upcomingDates.map((d) => {
                const active = d.dateStr === selectedDate;
                return (
                  <button
                    key={d.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(d.dateStr)}
                    className={`px-4 py-3 border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#141311] bg-[#141311] text-[#F7F5F0]'
                        : 'border-[#DFD9CE] bg-[#FCFBF8] text-[#141311] hover:border-[#8C6F47]'
                    }`}
                  >
                    <p className="text-xs font-medium">{d.label}</p>
                    <p className={`text-[11px] tabular-nums ${active ? 'text-[#D8B987]' : 'text-[#63605A]'}`}>
                      {d.sublabel}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {TIME_SLOTS.map((slot) => {
                const allowed = allowedSlotIds.includes(slot.id);
                const active = selectedSlotId === slot.id && allowed;
                const isNowPeriod = slot.id === currentPeriod;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled={!allowed}
                    onClick={() => setSelectedSlotId(slot.id)}
                    data-testid={`slot-${slot.id}`}
                    className={`px-3.5 py-3.5 border text-left transition-colors ${
                      !allowed
                        ? 'border-[#E6E1D7] bg-[#EFECE5]/60 text-[#A39D92] cursor-not-allowed'
                        : active
                        ? 'border-[#8C6F47] bg-[#FCFBF8] ring-1 ring-[#8C6F47] text-[#141311] cursor-pointer'
                        : 'border-[#DFD9CE] bg-[#FCFBF8] text-[#141311] hover:border-[#8C6F47] cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <SlotIcon
                        id={slot.id}
                        className={`w-4 h-4 ${allowed ? 'text-[#8C6F47]' : 'text-[#A39D92]'}`}
                      />
                      {isNowPeriod && allowed && (
                        <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-[#2E5E43]">
                          Now
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold leading-tight">{slot.period}</p>
                    <p className="font-mono text-[11px] tabular-nums opacity-80 mt-0.5">
                      {slot.displayTime}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 03. Screen Type / Auditorium */}
          <div className="border-t border-[#DFD9CE] pt-8">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-[#63605A] mb-4">
              <Monitor className="w-3.5 h-3.5 text-[#8C6F47]" />
              03. Select Screen &amp; Experience
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {availableScreens.map((screen) => {
                const active = screen.id === selectedScreenId;
                return (
                  <button
                    key={screen.id}
                    type="button"
                    onClick={() => setSelectedScreenId(screen.id)}
                    data-testid={`screen-${screen.id}`}
                    className={`p-4 border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#141311] bg-[#FCFBF8] ring-1 ring-[#141311]'
                        : 'border-[#DFD9CE] bg-[#FCFBF8] hover:border-[#8C6F47]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 mb-1">
                      <p className="text-sm font-semibold text-[#141311]">{screen.name}</p>
                      <span className="font-mono text-[11px] text-[#8C6F47] shrink-0 tabular-nums">
                        {screen.surcharge > 0 ? `+${formatRupees(screen.surcharge)}` : 'Base'}
                      </span>
                    </div>
                    <p className="text-xs text-[#63605A] leading-relaxed mb-2.5">
                      {screen.description}
                    </p>
                    <p className="text-[10px] uppercase tracking-[0.1em] text-[#63605A]">
                      {screen.features.join(' · ')}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 04. Interactive 60-Seat Theater Map */}
          <div className="border-t border-[#DFD9CE] pt-8">
            <h2 className="text-xs font-medium uppercase tracking-[0.14em] text-[#63605A] mb-4">
              04. Pick Your Exact Seats (60-Seat Limit)
            </h2>
            <SeatMap60
              sections={sections}
              seats={allSeats}
              bookedSeats={showtime.bookedSeats || []}
              selectedSeatCodes={selectedSeatCodes}
              screenId={selectedScreenId}
              capacity={Math.min(MAX_THEATER_CAPACITY, showtime.capacity || MAX_THEATER_CAPACITY)}
              onToggleSeat={handleToggleSeat}
            />
          </div>

          {/* 05. Guest Details */}
          <div className="border-t border-[#DFD9CE] pt-8">
            <h2 className="text-xs font-medium uppercase tracking-[0.14em] text-[#63605A] mb-5">
              05. Guest Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label
                  htmlFor="booking-name"
                  className="block text-xs font-medium text-[#141311] mb-2"
                >
                  Customer name
                </label>
                <input
                  id="booking-name"
                  type="text"
                  required
                  maxLength={80}
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    setError(null);
                  }}
                  placeholder="Enter your full name"
                  className="w-full px-4 py-3 bg-[#FCFBF8] border border-[#D4CEC2] text-sm text-[#141311] placeholder:text-[#9A958C] focus:border-[#8C6F47] focus:outline-none transition-colors"
                />
              </div>
              <div>
                <label
                  htmlFor="booking-mobile"
                  className="block text-xs font-medium text-[#141311] mb-2"
                >
                  Mobile number
                </label>
                <input
                  id="booking-mobile"
                  type="tel"
                  required
                  maxLength={15}
                  value={mobile}
                  onChange={(e) => {
                    setMobile(e.target.value);
                    setError(null);
                  }}
                  placeholder="10-digit mobile number"
                  className="w-full px-4 py-3 bg-[#FCFBF8] border border-[#D4CEC2] text-sm text-[#141311] placeholder:text-[#9A958C] focus:border-[#8C6F47] focus:outline-none transition-colors tabular-nums"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Sticky Booking Summary */}
        <aside className="lg:col-span-4 border border-[#DFD9CE] bg-[#FCFBF8] p-6 sm:p-7 lg:sticky lg:top-24">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#8C6F47] mb-5">
            Booking Summary
          </p>

          <div className="space-y-2.5 pb-5 border-b border-[#DFD9CE] text-xs">
            <div className="flex items-start justify-between gap-3">
              <span className="text-[#63605A]">Movie</span>
              <span className="font-medium text-[#141311] text-right">
                {selectedMovie?.title || '—'}
              </span>
            </div>
            <div className="flex items-start justify-between gap-3">
              <span className="text-[#63605A]">Screen</span>
              <span className="text-[#141311] text-right">{activeScreen.shortName}</span>
            </div>
            <div className="flex items-start justify-between gap-3 tabular-nums">
              <span className="text-[#63605A]">Showtime</span>
              <span className="text-[#141311] text-right">
                {formatShowDate(selectedDate)}
                <br />
                {activeSlot.label} · {activeSlot.displayTime}
              </span>
            </div>
          </div>

          <div className="py-5 border-b border-[#DFD9CE] space-y-2.5 text-xs tabular-nums">
            {selectedSeats.length === 0 ? (
              <p className="text-[#63605A]">Tap seats on the auditorium map to select them.</p>
            ) : (
              (Object.keys(groupedSummary) as TicketCategory[]).map((cat) => {
                const info = groupedSummary[cat];
                if (info.qty === 0) return null;
                return (
                  <div key={cat} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[#141311] font-medium">
                        {CATEGORY_LABELS[cat]} × {info.qty}
                      </p>
                      <p className="font-mono text-[11px] text-[#63605A] truncate">
                        {info.codes.join(', ')}
                      </p>
                    </div>
                    <span className="font-mono text-[#141311] shrink-0">
                      {formatRupees(info.subtotal)}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <div className="py-5 flex items-baseline justify-between tabular-nums">
            <div>
              <p className="text-sm font-medium text-[#141311]">Total Amount</p>
              <p className="text-[11px] text-[#63605A] mt-0.5">
                Pay at lounge counter on arrival
              </p>
            </div>
            <p className="font-display text-4xl font-medium text-[#141311]">
              {formatRupees(totalAmount)}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 px-4 py-3 bg-[#F6EEEE] border border-[#E2C8C8] text-xs text-[#8C3535] leading-relaxed"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || selectedSeats.length === 0}
            className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 bg-[#141311] text-[#F7F5F0] text-xs font-medium uppercase tracking-[0.12em] hover:bg-[#2B2925] disabled:opacity-45 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Reserving Seats...'
              : `Confirm ${selectedSeats.length > 0 ? `${selectedSeats.length} Seat${selectedSeats.length === 1 ? '' : 's'}` : 'Booking'}`}
            {!submitting && <ArrowRight className="w-3.5 h-3.5" />}
          </button>

          <p className="text-[11px] text-[#63605A] leading-relaxed mt-4 text-center">
            Each seat gets its own unique Ticket ID and live scannable QR code.
          </p>
        </aside>
      </form>

      {/* Recently Saved Digital Tickets on this device */}
      {recentPasses.length > 0 && (
        <div className="mt-16 pt-10 border-t border-[#DFD9CE]">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#8C6F47] mb-5">
            Your Recent Passes On This Device
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentPasses.slice(0, 6).map((p) => (
              <button
                key={p.shareToken}
                type="button"
                onClick={() => onNavigate(`/ticket/${p.shareToken}`)}
                className="text-left border border-[#DFD9CE] bg-[#FCFBF8] p-4 hover:border-[#8C6F47] transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="font-mono text-xs text-[#141311] truncate">{p.ticketId}</p>
                  <p className="text-xs text-[#63605A] mt-0.5 truncate">
                    {p.seatLabel} · {p.showTitle}
                  </p>
                </div>
                <Ticket className="w-4 h-4 text-[#8C6F47] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
