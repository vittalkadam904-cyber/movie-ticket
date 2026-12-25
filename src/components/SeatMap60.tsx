import { Check } from 'lucide-react';
import type {
  ScreenTypeId,
  SeatDefinition,
  SeatSectionConfig,
  TicketCategory,
} from '../types/cinema';
import { formatRupees, getSeatPrice } from '../lib/cinemaRules';
import {
  CoupleSofaIcon,
  NormalChairIcon,
  PremiumBedIcon,
  ReclinerIcon,
} from './SeatingIcons';

interface SeatMap60Props {
  sections: SeatSectionConfig[];
  seats: SeatDefinition[];
  bookedSeats: string[];
  selectedSeatCodes: string[];
  screenId: ScreenTypeId;
  capacity: number;
  onToggleSeat: (seat: SeatDefinition) => void;
}

function SectionIcon({ category, className }: { category: TicketCategory; className?: string }) {
  if (category === 'PREMIUM_BED') return <PremiumBedIcon className={className} />;
  if (category === 'COUPLE_SOFA') return <CoupleSofaIcon className={className} />;
  if (category === 'RECLINER') return <ReclinerIcon className={className} />;
  return <NormalChairIcon className={className} />;
}

export function SeatMap60({
  sections,
  seats,
  bookedSeats,
  selectedSeatCodes,
  screenId,
  capacity,
  onToggleSeat,
}: SeatMap60Props) {
  const bookedSet = new Set(bookedSeats);
  const selectedSet = new Set(selectedSeatCodes);
  const availableCount = Math.max(0, seats.length - bookedSeats.filter((c) => seats.some((s) => s.code === c)).length);

  return (
    <div className="border border-[#DFD9CE] bg-[#FCFBF8] p-5 sm:p-7">
      {/* Header & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#8C6F47] mb-1">
            Interactive Auditorium Map
          </p>
          <p className="text-xs text-[#63605A] tabular-nums">
            {availableCount} of {capacity} seats open (Max {capacity} members per show)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-[#63605A]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 border border-[#C9C0B0] bg-white inline-block" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 bg-[#141311] border border-[#141311] inline-block" />
            Selected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 bg-[#E6E1D7] border border-[#D4CEC2] inline-block" />
            Booked
          </span>
        </div>
      </div>

      {/* Curved Cinema Screen Indicator */}
      <div className="mb-8 px-4 sm:px-10">
        <div className="h-2.5 w-full rounded-t-[100%] border-t-2 border-x-0 border-[#8C6F47]/70 bg-gradient-to-b from-[#8C6F47]/15 to-transparent" />
        <p className="text-center text-[10px] tracking-[0.28em] uppercase text-[#8C6F47] mt-1.5">
          All eyes this way · Screen
        </p>
      </div>

      {/* Grouped Seat Sections */}
      <div className="space-y-7 overflow-x-auto pb-2">
        {sections.map((section) => {
          const sectionSeats = seats.filter((s) => s.category === section.category);
          if (sectionSeats.length === 0) return null;

          const sectionPrice = getSeatPrice({ basePrice: section.basePrice }, screenId);
          const sectionOpen = sectionSeats.filter((s) => !bookedSet.has(s.code)).length;

          // Group into visual rows
          const rows: SeatDefinition[][] = [];
          for (let i = 0; i < sectionSeats.length; i += section.perRow) {
            rows.push(sectionSeats.slice(i, i + section.perRow));
          }

          return (
            <div key={section.category} className="min-w-[300px]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD9CE] pb-2 mb-3.5">
                <div className="flex items-center gap-2 text-[#141311]">
                  <SectionIcon category={section.category} className="w-4 h-4 text-[#8C6F47]" />
                  <span className="text-xs font-medium uppercase tracking-[0.1em]">
                    {section.label}
                  </span>
                  <span className="text-[11px] text-[#63605A] hidden sm:inline">
                    · {section.rowLabel}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px] tabular-nums">
                  <span className="text-[#63605A]">
                    {sectionOpen}/{sectionSeats.length} open
                  </span>
                  <span className="font-mono font-medium text-[#141311]">
                    {formatRupees(sectionPrice)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {rows.map((row, rIdx) => {
                  const gridClass =
                    section.category === 'PREMIUM_BED'
                      ? 'grid grid-cols-4 gap-2 max-w-[360px] mx-auto'
                      : section.category === 'COUPLE_SOFA'
                      ? 'grid grid-cols-5 gap-1.5 sm:gap-2 max-w-[360px] mx-auto'
                      : section.category === 'RECLINER'
                      ? 'grid grid-cols-6 gap-1.5 sm:gap-2 max-w-[400px] mx-auto'
                      : 'grid grid-cols-5 sm:grid-cols-10 gap-1.5 sm:gap-2 max-w-[480px] mx-auto';
                  return (
                    <div
                      key={`${section.category}-${rIdx}`}
                      className={gridClass}
                    >
                      {row.map((seat) => {
                        const isBooked = bookedSet.has(seat.code);
                        const isSelected = selectedSet.has(seat.code);
                        const heightClass =
                          section.category === 'PREMIUM_BED'
                            ? 'h-11 sm:h-12'
                            : section.category === 'COUPLE_SOFA'
                            ? 'h-10 sm:h-11'
                            : section.category === 'RECLINER'
                            ? 'h-10 sm:h-11'
                            : 'h-9 sm:h-10';

                        return (
                          <button
                            key={seat.code}
                            type="button"
                            disabled={isBooked}
                            onClick={() => onToggleSeat(seat)}
                            aria-label={`${seat.label} — ${formatRupees(sectionPrice)} — ${
                              isBooked ? 'Booked' : isSelected ? 'Selected' : 'Available'
                            }`}
                            aria-pressed={isSelected}
                            data-testid={`seat-${seat.code}`}
                            className={`${heightClass} w-full relative border text-[11px] font-mono tabular-nums flex flex-col items-center justify-center transition-colors ${
                              isBooked
                                ? 'bg-[#E6E1D7] border-[#D4CEC2] text-[#9A958C] cursor-not-allowed line-through'
                                : isSelected
                                ? 'bg-[#141311] border-[#141311] text-[#F7F5F0] cursor-pointer'
                                : 'bg-white border-[#C9C0B0] text-[#141311] hover:border-[#8C6F47] hover:bg-[#FAF6EE] cursor-pointer'
                            }`}
                          >
                            {isSelected && (
                              <Check className="w-2.5 h-2.5 text-[#D8B987] absolute top-1 right-1" />
                            )}
                            <span className="leading-none font-medium">{seat.code}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Exit & Lounge Footnote */}
      <div className="mt-7 pt-3 border-t border-dashed border-[#DFD9CE] flex items-center justify-between text-[10px] tracking-[0.16em] uppercase text-[#63605A]">
        <span>← Entry &amp; QR Check-In</span>
        <span>Max Capacity: {capacity}</span>
      </div>
    </div>
  );
}
