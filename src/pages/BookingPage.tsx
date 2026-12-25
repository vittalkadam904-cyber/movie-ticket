import { useState, type FormEvent } from 'react';
import { ArrowRight, Minus, Plus, Ticket } from 'lucide-react';
import type { Inventory, ShowConfig, TicketPass } from '../types/cinema';
import {
  calculateBookingTotal,
  formatRupees,
  formatShowDate,
  formatShowTime,
  getAvailableCounts,
  validateBookingRequest,
} from '../lib/cinemaRules';
import { createBooking, loadRecentPassesLocally } from '../lib/cinemaService';
import { NormalChairIcon, PremiumBedIcon } from '../components/SeatingIcons';

interface BookingPageProps {
  show: ShowConfig;
  inventory: Inventory;
  initialized: boolean;
  onBookingComplete: (result: {
    bookingId: string;
    totalAmount: number;
    passes: TicketPass[];
    show: ShowConfig;
  }) => void;
  onNavigate: (path: string) => void;
}

export function BookingPage({
  show,
  inventory,
  initialized,
  onBookingComplete,
  onNavigate,
}: BookingPageProps) {
  const [premiumBedQty, setPremiumBedQty] = useState(0);
  const [normalChairQty, setNormalChairQty] = useState(0);
  const [customerName, setCustomerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recentPasses = loadRecentPassesLocally();
  const { premiumBedsAvailable, normalChairsAvailable } = getAvailableCounts(inventory);
  const totalTickets = premiumBedQty + normalChairQty;
  const totalAmount = calculateBookingTotal(inventory, premiumBedQty, normalChairQty);

  const adjustBed = (delta: number) => {
    setError(null);
    setPremiumBedQty((prev) => Math.max(0, Math.min(premiumBedsAvailable, prev + delta)));
  };

  const adjustChair = (delta: number) => {
    setError(null);
    setNormalChairQty((prev) => Math.max(0, Math.min(normalChairsAvailable, prev + delta)));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!initialized) {
      setError(
        'Screening inventory is not initialized yet. An administrator needs to sign in once at Admin Login.',
      );
      return;
    }

    const validation = validateBookingRequest(inventory, {
      customerName,
      mobile,
      premiumBedQty,
      normalChairQty,
    });
    if (!validation.valid) {
      setError(validation.error);
      return;
    }

    setSubmitting(true);
    try {
      const result = await createBooking({
        customerName,
        mobile,
        premiumBedQty,
        normalChairQty,
      });
      onBookingComplete(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm booking. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-5 sm:px-8 py-12 lg:py-16 animate-editorial-enter">
      <div className="max-w-2xl mb-10">
        <p className="text-xs tracking-[0.14em] uppercase text-[#8C6F47] mb-3">
          Reserve Seats
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#141311] mb-3">
          {show.title}
        </h1>
        <p className="text-sm text-[#63605A] tabular-nums">
          {formatShowDate(show.showDate)} · {formatShowTime(show.showTime)} · {show.venue}
        </p>
      </div>

      {!initialized && (
        <div className="mb-8 border border-[#DFD9CE] bg-[#EFECE5] px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-sm">
          <p className="text-[#141311]">
            Live screening inventory has not been initialized yet. Sign in as administrator once to activate bookings.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/admin')}
            className="text-xs font-medium uppercase tracking-[0.08em] text-[#8C6F47] underline underline-offset-4 cursor-pointer"
          >
            Go to Admin
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left: Seat Selection & Guest Details */}
        <div className="lg:col-span-7 space-y-10">
          <div>
            <h2 className="text-xs font-medium uppercase tracking-[0.14em] text-[#63605A] mb-5">
              01. Choose Your Place
            </h2>

            <div className="space-y-4">
              {/* Premium Bed Option */}
              <div
                className={`border transition-colors p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6 ${
                  premiumBedQty > 0
                    ? 'border-[#8C6F47] bg-[#FCFBF8]'
                    : 'border-[#DFD9CE] bg-[#FCFBF8]'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 border border-[#DFD9CE] flex items-center justify-center text-[#8C6F47] shrink-0">
                    <PremiumBedIcon className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display text-2xl font-medium text-[#141311] leading-none mb-1.5">
                      Premium Bed
                    </h3>
                    <p className="text-xs text-[#63605A] tabular-nums mb-1">
                      Available: {premiumBedsAvailable} / {inventory.premiumBedsTotal}
                    </p>
                    <p className="text-sm font-medium text-[#141311] tabular-nums">
                      Price: {formatRupees(inventory.premiumBedPrice)} per ticket
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => adjustBed(-1)}
                    disabled={premiumBedQty <= 0}
                    aria-label="Decrease Premium Bed quantity"
                    className="w-10 h-10 border border-[#D4CEC2] flex items-center justify-center text-[#141311] hover:border-[#8C6F47] disabled:opacity-35 transition-colors cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span
                    className="w-8 text-center font-mono text-base font-medium tabular-nums"
                    data-testid="qty-premium-bed"
                  >
                    {premiumBedQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustBed(1)}
                    disabled={premiumBedQty >= premiumBedsAvailable}
                    aria-label="Increase Premium Bed quantity"
                    className="w-10 h-10 border border-[#D4CEC2] flex items-center justify-center text-[#141311] hover:border-[#8C6F47] disabled:opacity-35 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Normal Chair Option */}
              <div
                className={`border transition-colors p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6 ${
                  normalChairQty > 0
                    ? 'border-[#8C6F47] bg-[#FCFBF8]'
                    : 'border-[#DFD9CE] bg-[#FCFBF8]'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 border border-[#DFD9CE] flex items-center justify-center text-[#8C6F47] shrink-0">
                    <NormalChairIcon className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display text-2xl font-medium text-[#141311] leading-none mb-1.5">
                      Normal Chair
                    </h3>
                    <p className="text-xs text-[#63605A] tabular-nums mb-1">
                      Available: {normalChairsAvailable} / {inventory.normalChairsTotal}
                    </p>
                    <p className="text-sm font-medium text-[#141311] tabular-nums">
                      Price: {formatRupees(inventory.normalChairPrice)} per ticket
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => adjustChair(-1)}
                    disabled={normalChairQty <= 0}
                    aria-label="Decrease Normal Chair quantity"
                    className="w-10 h-10 border border-[#D4CEC2] flex items-center justify-center text-[#141311] hover:border-[#8C6F47] disabled:opacity-35 transition-colors cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span
                    className="w-8 text-center font-mono text-base font-medium tabular-nums"
                    data-testid="qty-normal-chair"
                  >
                    {normalChairQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustChair(1)}
                    disabled={normalChairQty >= normalChairsAvailable}
                    aria-label="Increase Normal Chair quantity"
                    className="w-10 h-10 border border-[#D4CEC2] flex items-center justify-center text-[#141311] hover:border-[#8C6F47] disabled:opacity-35 transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Guest Details */}
          <div className="border-t border-[#DFD9CE] pt-8">
            <h2 className="text-xs font-medium uppercase tracking-[0.14em] text-[#63605A] mb-5">
              02. Guest Details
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

        {/* Right: Booking Summary */}
        <aside className="lg:col-span-5 border border-[#DFD9CE] bg-[#FCFBF8] p-7 sm:p-8 lg:sticky lg:top-24">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#8C6F47] mb-5">
            Booking Summary
          </p>

          <div className="space-y-3 pb-5 border-b border-[#DFD9CE] text-sm">
            <div className="flex items-center justify-between">
              <span className="text-[#63605A]">Screening</span>
              <span className="font-medium text-[#141311] text-right">{show.title}</span>
            </div>
            <div className="flex items-center justify-between tabular-nums">
              <span className="text-[#63605A]">Date &amp; Time</span>
              <span className="text-[#141311]">
                {formatShowDate(show.showDate)} · {formatShowTime(show.showTime)}
              </span>
            </div>
          </div>

          <div className="py-5 border-b border-[#DFD9CE] space-y-3 text-sm tabular-nums">
            {totalTickets === 0 ? (
              <p className="text-[#63605A]">No seats selected yet.</p>
            ) : (
              <>
                {premiumBedQty > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#141311]">
                      Premium Bed × {premiumBedQty}
                    </span>
                    <span className="font-mono text-[#141311]">
                      {formatRupees(premiumBedQty * inventory.premiumBedPrice)}
                    </span>
                  </div>
                )}
                {normalChairQty > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#141311]">
                      Normal Chair × {normalChairQty}
                    </span>
                    <span className="font-mono text-[#141311]">
                      {formatRupees(normalChairQty * inventory.normalChairPrice)}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="py-5 flex items-baseline justify-between tabular-nums">
            <div>
              <p className="text-sm font-medium text-[#141311]">Total Amount</p>
              <p className="text-xs text-[#63605A] mt-0.5">
                Pay at lounge counter upon arrival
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
            disabled={submitting || totalTickets === 0}
            className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 bg-[#141311] text-[#F7F5F0] text-xs font-medium uppercase tracking-[0.12em] hover:bg-[#2B2925] disabled:opacity-45 transition-colors cursor-pointer"
          >
            {submitting ? 'Reserving Tickets...' : 'Confirm Booking'}
            {!submitting && <ArrowRight className="w-3.5 h-3.5" />}
          </button>

          <p className="text-[11px] text-[#63605A] leading-relaxed mt-4 text-center">
            Each ticket receives its own unique ID and unpredictable QR verification pass.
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
                    {p.seatLabel} · {p.holderName}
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
