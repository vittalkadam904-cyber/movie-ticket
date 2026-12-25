import { lazy, Suspense } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Inventory, ShowConfig } from '../types/cinema';
import {
  formatRupees,
  formatShowDate,
  formatShowTime,
  getAvailableCounts,
} from '../lib/cinemaRules';
import { NormalChairIcon, PremiumBedIcon } from '../components/SeatingIcons';

const TicketScene3D = lazy(() =>
  import('../components/TicketScene3D').then((m) => ({ default: m.TicketScene3D })),
);

const SCREENING_ROOM_IMG = '/src/assets/images/cinema_screening_room_1798196360646.jpg';
const PREMIUM_BED_IMG = '/src/assets/images/premium_bed_lounge_1798196362273.jpg';
const CLASSIC_CHAIR_IMG = '/src/assets/images/classic_cinema_chair_1798196362463.jpg';

interface HomePageProps {
  show: ShowConfig;
  inventory: Inventory;
  onNavigate: (path: string) => void;
}

export function HomePage({ show, inventory, onNavigate }: HomePageProps) {
  const { premiumBedsAvailable, normalChairsAvailable } = getAvailableCounts(inventory);

  const steps = [
    {
      num: '01',
      title: 'Choose your place.',
      body: 'Select from our intimate lounge beds or classic cinema chairs with live seat counts.',
    },
    {
      num: '02',
      title: 'Get your digital ticket.',
      body: 'Receive a uniquely numbered pass and scannable QR code saved immediately to your phone.',
    },
    {
      num: '03',
      title: 'Scan and enjoy the show.',
      body: 'Show your ticket at the entrance for instant verification and step inside.',
    },
  ];

  return (
    <div className="bg-[#F7F5F0] text-[#141311]">
      {/* Hero Section with Interactive 3D Cinema Ticket */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-10 pb-16 lg:min-h-[calc(100vh-4rem)] lg:py-12 flex items-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-6 items-center w-full">
          <div className="lg:col-span-6">
            <p className="text-xs tracking-[0.16em] uppercase text-[#8C6F47] mb-5">
              {show.venue} · {formatShowTime(show.showTime)}
            </p>
            <h1 className="font-display text-[clamp(2.75rem,4.5vw,4.15rem)] font-medium tracking-[-0.02em] leading-[1.04] text-[#141311] mb-6">
              <span className="block sm:whitespace-nowrap">Your Night.</span>
              <span className="block sm:whitespace-nowrap">Your Screen.</span>
              <span className="block sm:whitespace-nowrap">Your Experience.</span>
            </h1>
            <p className="text-base sm:text-lg text-[#63605A] leading-relaxed max-w-md mb-9">
              A little escape from the everyday.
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
                  showTitle={show.title}
                  showDateLabel={formatShowDate(show.showDate)}
                  showTimeLabel={formatShowTime(show.showTime)}
                  priceLabel={formatRupees(inventory.premiumBedPrice)}
                />
              </Suspense>
            </div>
            <p className="text-center text-[11px] tracking-[0.12em] uppercase text-[#63605A] mt-2">
              Drag to rotate · Tonight: {show.title}
            </p>
          </div>
        </div>
      </section>

      {/* Screening Room Editorial Visual + Tonight Strip */}
      <section className="border-t border-[#DFD9CE]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-end mb-10">
            <div className="lg:col-span-7">
              <p className="text-xs tracking-[0.14em] uppercase text-[#8C6F47] mb-3">
                Now Screening
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#141311]">
                {show.title}
              </h2>
            </div>
            <div className="lg:col-span-5 lg:text-right text-sm text-[#63605A] tabular-nums">
              <p>{formatShowDate(show.showDate)} · {formatShowTime(show.showTime)}</p>
              <p className="mt-1">
                {premiumBedsAvailable + normalChairsAvailable} of{' '}
                {inventory.premiumBedsTotal + inventory.normalChairsTotal} places open
              </p>
            </div>
          </div>

          <div className="overflow-hidden border border-[#DFD9CE] bg-[#EFECE5] aspect-[16/9]">
            <img
              src={SCREENING_ROOM_IMG}
              alt="Intimate minimalist hostel mini cinema screening room with warm plaster walls, oak acoustic slats, and charcoal seating"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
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

      {/* Seating Categories Preview */}
      <section className="border-t border-[#DFD9CE]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-24">
          <div className="flex flex-wrap items-end justify-between gap-6 mb-12">
            <div>
              <p className="text-xs tracking-[0.14em] uppercase text-[#8C6F47] mb-3">
                Seating
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-[#141311]">
                Two ways to watch
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/book')}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#141311] border-b border-[#141311] pb-1 hover:text-[#8C6F47] hover:border-[#8C6F47] transition-colors cursor-pointer"
            >
              Reserve your place
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-10">
            <article className="group border border-[#DFD9CE] bg-[#FCFBF8] flex flex-col">
              <div className="aspect-[4/3] overflow-hidden bg-[#EFECE5]">
                <img
                  src={PREMIUM_BED_IMG}
                  alt="Minimalist charcoal linen Premium Bed daybed lounge in the mini cinema"
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="p-7 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4 mb-3">
                    <div className="flex items-center gap-2.5 text-[#141311]">
                      <PremiumBedIcon className="w-5 h-5 text-[#8C6F47]" />
                      <h3 className="font-display text-2xl sm:text-3xl font-medium">
                        Premium Bed
                      </h3>
                    </div>
                    <span className="font-mono text-base text-[#141311] tabular-nums">
                      {formatRupees(inventory.premiumBedPrice)}
                    </span>
                  </div>
                  <p className="text-sm text-[#63605A] leading-relaxed mb-6">
                    Tailored full-length linen daybed lounge positioned for unobstructed screen sightlines.
                  </p>
                </div>
                <div className="pt-4 border-t border-[#DFD9CE] flex items-center justify-between text-xs text-[#63605A] tabular-nums">
                  <span>
                    Available: {premiumBedsAvailable} / {inventory.premiumBedsTotal}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('/book')}
                    className="font-medium text-[#141311] hover:text-[#8C6F47] transition-colors cursor-pointer"
                  >
                    Select Bed →
                  </button>
                </div>
              </div>
            </article>

            <article className="group border border-[#DFD9CE] bg-[#FCFBF8] flex flex-col">
              <div className="aspect-[4/3] overflow-hidden bg-[#EFECE5]">
                <img
                  src={CLASSIC_CHAIR_IMG}
                  alt="Sculptural charcoal wool Normal Chair cinema armchair with brushed bronze armrests"
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="p-7 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4 mb-3">
                    <div className="flex items-center gap-2.5 text-[#141311]">
                      <NormalChairIcon className="w-5 h-5 text-[#8C6F47]" />
                      <h3 className="font-display text-2xl sm:text-3xl font-medium">
                        Normal Chair
                      </h3>
                    </div>
                    <span className="font-mono text-base text-[#141311] tabular-nums">
                      {formatRupees(inventory.normalChairPrice)}
                    </span>
                  </div>
                  <p className="text-sm text-[#63605A] leading-relaxed mb-6">
                    Ergonomic upholstered cinema seating designed for comfortable feature-length screenings.
                  </p>
                </div>
                <div className="pt-4 border-t border-[#DFD9CE] flex items-center justify-between text-xs text-[#63605A] tabular-nums">
                  <span>
                    Available: {normalChairsAvailable} / {inventory.normalChairsTotal}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('/book')}
                    className="font-medium text-[#141311] hover:text-[#8C6F47] transition-colors cursor-pointer"
                  >
                    Select Chair →
                  </button>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>
    </div>
  );
}
