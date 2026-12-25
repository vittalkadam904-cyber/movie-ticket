import { lazy, Suspense } from 'react';
import { ArrowRight, Clock, Monitor } from 'lucide-react';
import {
  DEFAULT_SEAT_SECTIONS,
  MAX_THEATER_CAPACITY,
  SCREEN_TYPES,
  TIME_SLOTS,
  type Inventory,
  type MovieRecord,
  type ShowConfig,
} from '../types/cinema';
import {
  formatRupees,
  formatShowDate,
  formatShowTime,
  getDynamicSeatSections,
  getTimeOfDayGreeting,
} from '../lib/cinemaRules';
import {
  CoupleSofaIcon,
  NormalChairIcon,
  PremiumBedIcon,
  ReclinerIcon,
} from '../components/SeatingIcons';

const TicketScene3D = lazy(() =>
  import('../components/TicketScene3D').then((m) => ({ default: m.TicketScene3D })),
);

const SCREENING_ROOM_IMG = '/src/assets/images/cinema_screening_room_1798196360646.jpg';

interface HomePageProps {
  show: ShowConfig;
  inventory: Inventory;
  movies: MovieRecord[];
  onNavigate: (path: string) => void;
}

export function HomePage({ show, inventory, movies, onNavigate }: HomePageProps) {
  const activeMovies = movies.filter((m) => m.active !== false);
  const featuredMovie = activeMovies.find((m) => m.featured) || activeMovies[0];
  const greeting = getTimeOfDayGreeting();
  const sections = getDynamicSeatSections(inventory);

  const steps = [
    {
      num: '01',
      title: 'Choose movie & screen.',
      body: 'Pick from live movies running across Standard HD, 4K Laser, Dolby Atmos, and Rooftop Open Air.',
    },
    {
      num: '02',
      title: 'Pick your exact seat.',
      body: 'Choose Morning, Afternoon, Evening, or Night shows on our 60-seat interactive theater map.',
    },
    {
      num: '03',
      title: 'Scan and enjoy the show.',
      body: 'Show your digital QR pass at entry for instant animated check-in confirmation.',
    },
  ];

  const renderSectionIcon = (cat: string) => {
    if (cat === 'PREMIUM_BED') return <PremiumBedIcon className="w-5 h-5 text-[#8C6F47]" />;
    if (cat === 'COUPLE_SOFA') return <CoupleSofaIcon className="w-5 h-5 text-[#8C6F47]" />;
    if (cat === 'RECLINER') return <ReclinerIcon className="w-5 h-5 text-[#8C6F47]" />;
    return <NormalChairIcon className="w-5 h-5 text-[#8C6F47]" />;
  };

  return (
    <div className="bg-[#F7F5F0] text-[#141311]">
      {/* Hero Section with Interactive 3D Cinema Ticket */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-10 pb-16 lg:min-h-[calc(100vh-4rem)] lg:py-12 flex items-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-6 items-center w-full">
          <div className="lg:col-span-6">
            <p className="text-xs tracking-[0.16em] uppercase text-[#8C6F47] mb-5">
              {greeting} · {MAX_THEATER_CAPACITY}-Seat Mini Cinema
            </p>
            <h1 className="font-display text-[clamp(2.75rem,4.5vw,4.15rem)] font-medium tracking-[-0.02em] leading-[1.04] text-[#141311] mb-6">
              <span className="block sm:whitespace-nowrap">Your Night.</span>
              <span className="block sm:whitespace-nowrap">Your Screen.</span>
              <span className="block sm:whitespace-nowrap">Your Experience.</span>
            </h1>
            <p className="text-base sm:text-lg text-[#63605A] leading-relaxed max-w-md mb-9">
              A little escape from the everyday. Four curated screens, Morning to Night shows, and 60 tailored seats per screening.
            </p>

            <div className="flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('/book')}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-[#141311] text-[#F7F5F0] text-xs font-medium tracking-[0.1em] uppercase hover:bg-[#2B2925] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Book Your Ticket
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="px-5 py-3.5 border border-[#D4CEC2] text-[#141311] text-xs font-medium tracking-[0.08em] uppercase hover:border-[#8C6F47] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Admin / Scanner Login
              </button>
            </div>
          </div>

          {/* Interactive 3D Ticket Stage */}
          <div className="lg:col-span-6 relative">
            <div className="aspect-[16/11] w-full relative">
              <Suspense
                fallback={
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="w-4/5 max-w-md aspect-[2/1] border border-[#DFD9CE] bg-[#FCFBF8] flex items-center justify-center text-xs text-[#63605A]">
                      Loading admission pass…
                    </div>
                  </div>
                }
              >
                <TicketScene3D
                  showTitle={featuredMovie?.title || show.title}
                  showDateLabel={formatShowDate(show.showDate)}
                  showTimeLabel={formatShowTime(show.showTime)}
                  priceLabel={formatRupees(inventory.premiumBedPrice)}
                />
              </Suspense>
            </div>
            <p className="text-center text-[11px] tracking-[0.12em] uppercase text-[#63605A] mt-2">
              Drag to rotate · Now Showing: {featuredMovie?.title || show.title}
            </p>
          </div>
        </div>
      </section>

      {/* Live Movies Running / Now Showing */}
      <section className="border-t border-[#DFD9CE]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-24">
          <div className="flex flex-wrap items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs tracking-[0.14em] uppercase text-[#8C6F47] mb-3">
                Now Showing
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#141311]">
                Live movies running
              </h2>
            </div>
            <p className="text-xs uppercase tracking-[0.12em] text-[#63605A] tabular-nums">
              {TIME_SLOTS.map((t) => t.period).join(' · ')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {activeMovies.map((movie) => (
              <article
                key={movie.movieId}
                className="group border border-[#DFD9CE] bg-[#FCFBF8] flex flex-col overflow-hidden"
              >
                <div className="aspect-[3/4] overflow-hidden bg-[#EFECE5] relative">
                  <img
                    src={movie.posterUrl}
                    alt={movie.title}
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                    referrerPolicy="no-referrer"
                  />
                  <span className="absolute top-3 left-3 px-2.5 py-1 bg-[#141311]/85 text-[#F7F5F0] text-[10px] font-medium uppercase tracking-[0.12em]">
                    {movie.rating} · {movie.durationMins} min
                  </span>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.12em] text-[#8C6F47] mb-1.5">
                      {movie.genre}
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-medium text-[#141311] mb-2">
                      {movie.title}
                    </h3>
                    <p className="text-xs text-[#63605A] leading-relaxed mb-5">
                      {movie.tagline}
                    </p>
                  </div>
                  <div className="pt-4 border-t border-[#DFD9CE] flex items-center justify-between text-xs">
                    <span className="text-[#63605A]">{movie.language}</span>
                    <button
                      type="button"
                      onClick={() => onNavigate(`/book?movie=${encodeURIComponent(movie.movieId)}`)}
                      className="font-medium text-[#141311] hover:text-[#8C6F47] transition-colors cursor-pointer"
                    >
                      Book Seats →
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Screen Formats & Showtimes Strip */}
      <section className="border-t border-[#DFD9CE] bg-[#EFECE5]/45">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start mb-12">
            <div className="lg:col-span-6">
              <p className="text-xs tracking-[0.14em] uppercase text-[#8C6F47] mb-3">
                Auditoriums &amp; Formats
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#141311] mb-4">
                Four ways to experience film
              </h2>
              <p className="text-sm text-[#63605A] leading-relaxed max-w-md">
                Every auditorium maintains an intimate limit of {MAX_THEATER_CAPACITY} guests per show for clear sightlines and warm acoustics.
              </p>
            </div>
            <div className="lg:col-span-6 overflow-hidden border border-[#DFD9CE] bg-[#EFECE5] aspect-[16/9]">
              <img
                src={SCREENING_ROOM_IMG}
                alt="Intimate minimalist hostel mini cinema screening room"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {SCREEN_TYPES.map((screen) => (
              <div key={screen.id} className="border border-[#DFD9CE] bg-[#FCFBF8] p-5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <Monitor className="w-4 h-4 text-[#8C6F47]" />
                  <span className="font-mono text-[11px] text-[#63605A] tabular-nums">
                    {screen.surcharge > 0 ? `+${formatRupees(screen.surcharge)}` : 'Standard'}
                  </span>
                </div>
                <h3 className="font-display text-xl font-medium text-[#141311] mb-1.5">
                  {screen.shortName}
                </h3>
                <p className="text-xs text-[#63605A] leading-relaxed mb-3">
                  {screen.description}
                </p>
                <p className="text-[10px] uppercase tracking-[0.1em] text-[#8C6F47]">
                  {screen.features.join(' · ')}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-10 pt-8 border-t border-[#DFD9CE] grid grid-cols-2 sm:grid-cols-4 gap-5">
            {TIME_SLOTS.map((slot) => (
              <div key={slot.id} className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#8C6F47] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#141311]">{slot.label}</p>
                  <p className="font-mono text-xs text-[#63605A] tabular-nums">
                    {slot.displayTime}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Seating Sections Overview (60 Seats Total) */}
      <section className="border-t border-[#DFD9CE]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-24">
          <div className="flex flex-wrap items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs tracking-[0.14em] uppercase text-[#8C6F47] mb-3">
                Seating · {MAX_THEATER_CAPACITY} Members Max
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#141311]">
                Four seating sections
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/book')}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#141311] border-b border-[#141311] pb-1 hover:text-[#8C6F47] hover:border-[#8C6F47] transition-colors cursor-pointer"
            >
              Open 60-seat map
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {(sections.length ? sections : DEFAULT_SEAT_SECTIONS).map((section) => (
              <article
                key={section.category}
                className="border border-[#DFD9CE] bg-[#FCFBF8] p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    {renderSectionIcon(section.category)}
                    <span className="font-mono text-sm font-medium text-[#141311] tabular-nums">
                      {formatRupees(section.basePrice)}
                    </span>
                  </div>
                  <h3 className="font-display text-2xl font-medium text-[#141311] mb-1.5">
                    {section.label}
                  </h3>
                  <p className="text-xs text-[#63605A] leading-relaxed mb-5">
                    {section.description}
                  </p>
                </div>
                <div className="pt-3 border-t border-[#DFD9CE] flex items-center justify-between text-[11px] text-[#63605A] tabular-nums">
                  <span>{section.totalSeats} seats</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('/book')}
                    className="font-medium text-[#141311] hover:text-[#8C6F47] cursor-pointer"
                  >
                    Select →
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Three-Step Experience */}
      <section className="border-t border-[#DFD9CE] bg-[#EFECE5]/45">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-24">
          <p className="text-xs tracking-[0.14em] uppercase text-[#8C6F47] mb-10">
            How It Works
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 lg:gap-14">
            {steps.map((step) => (
              <div key={step.num} className="border-t border-[#141311]/15 pt-6">
                <p className="font-mono text-xs text-[#8C6F47] tabular-nums mb-4">{step.num}</p>
                <h3 className="font-display text-2xl sm:text-3xl font-medium text-[#141311] mb-3">
                  {step.title}
                </h3>
                <p className="text-sm text-[#63605A] leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
