import {
  DEFAULT_SEAT_SECTIONS,
  MAX_THEATER_CAPACITY,
  SCREEN_TYPES,
  TIME_SLOTS,
  type Inventory,
  type ScreenTypeId,
  type SeatDefinition,
  type SeatSectionConfig,
  type ShowtimeInventory,
  type TicketCategory,
  type TicketStatus,
  type TimeSlotId,
} from '../types/cinema';

export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  PREMIUM_BED: 'Premium Bed',
  COUPLE_SOFA: 'Couple Sofa',
  RECLINER: 'Recliner',
  NORMAL_CHAIR: 'Normal Chair',
};

export const MOBILE_REGEX = /^[0-9+\-\s]{10,15}$/;
export const ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export function getScreenType(id: ScreenTypeId) {
  return SCREEN_TYPES.find((s) => s.id === id) || SCREEN_TYPES[0];
}

export function getTimeSlot(id: TimeSlotId) {
  return TIME_SLOTS.find((t) => t.id === id) || TIME_SLOTS[2];
}

export function getCurrentTimePeriod(hour = new Date().getHours()): TimeSlotId {
  if (hour >= 5 && hour < 12) return 'MORNING';
  if (hour >= 12 && hour < 17) return 'AFTERNOON';
  if (hour >= 17 && hour < 21) return 'EVENING';
  return 'NIGHT';
}

export function getTimeOfDayGreeting(hour = new Date().getHours()): string {
  const slot = getCurrentTimePeriod(hour);
  if (slot === 'MORNING') return 'Good Morning';
  if (slot === 'AFTERNOON') return 'Good Afternoon';
  if (slot === 'EVENING') return 'Good Evening';
  return 'Night Screening';
}

export function getUpcomingDates(count = 3, baseDate = new Date()): {
  dateStr: string;
  label: string;
  sublabel: string;
}[] {
  const out: { dateStr: string; label: string; sublabel: string }[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const label =
      i === 0
        ? 'Today'
        : i === 1
        ? 'Tomorrow'
        : d.toLocaleDateString('en-IN', { weekday: 'short' });
    const sublabel = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    out.push({ dateStr, label, sublabel });
  }
  return out;
}

export function buildShowtimeKey(
  movieId: string,
  screenId: ScreenTypeId,
  showDate: string,
  timeSlot: TimeSlotId,
): string {
  const safeMovie = movieId.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 32) || 'show';
  const safeDate = showDate.replace(/[^0-9]/g, '').slice(0, 8) || '20260101';
  return `${safeMovie}_${screenId}_${safeDate}_${timeSlot}`;
}

export function getDynamicSeatSections(inv?: Partial<Inventory>): SeatSectionConfig[] {
  const isLegacyDoc = inv && inv.coupleSofasTotal === undefined && inv.reclinersTotal === undefined;
  return DEFAULT_SEAT_SECTIONS.map((section) => {
    if (!inv) return section;
    if (section.category === 'PREMIUM_BED') {
      return {
        ...section,
        totalSeats: isLegacyDoc ? section.totalSeats : (inv.premiumBedsTotal ?? section.totalSeats),
        basePrice: inv.premiumBedPrice ?? section.basePrice,
      };
    }
    if (section.category === 'COUPLE_SOFA') {
      return {
        ...section,
        totalSeats: inv.coupleSofasTotal ?? section.totalSeats,
        basePrice: inv.coupleSofaPrice ?? section.basePrice,
      };
    }
    if (section.category === 'RECLINER') {
      return {
        ...section,
        totalSeats: inv.reclinersTotal ?? section.totalSeats,
        basePrice: inv.reclinerPrice ?? section.basePrice,
      };
    }
    return {
      ...section,
      totalSeats: isLegacyDoc ? section.totalSeats : (inv.normalChairsTotal ?? section.totalSeats),
      basePrice: inv.normalChairPrice ?? section.basePrice,
    };
  });
}

/**
 * Generates up to 60 individually numbered seats across the 4 theater sections:
 * Premium Beds (B1-B8), Couple Sofas (S1-S10), Recliners (R1-R12), Normal Chairs (C1-C30).
 */
export function buildTheaterSeats(sections: SeatSectionConfig[] = DEFAULT_SEAT_SECTIONS): SeatDefinition[] {
  const seats: SeatDefinition[] = [];
  let rowCursor = 0;

  for (const section of sections) {
    const cappedCount = Math.max(0, Math.min(section.totalSeats, MAX_THEATER_CAPACITY - seats.length));
    for (let i = 0; i < cappedCount; i++) {
      const num = i + 1;
      const code = `${section.prefix}${num}`;
      const rowOffset = Math.floor(i / Math.max(1, section.perRow));
      seats.push({
        code,
        label: `${section.shortLabel} ${code}`,
        category: section.category,
        rowIndex: rowCursor + rowOffset,
        seatNumber: num,
        basePrice: section.basePrice,
      });
    }
    rowCursor += Math.ceil(cappedCount / Math.max(1, section.perRow));
  }

  return seats;
}

export function getSeatPrice(seat: Pick<SeatDefinition, 'basePrice'>, screenId: ScreenTypeId): number {
  const screen = getScreenType(screenId);
  return Math.max(1, Math.round(seat.basePrice + screen.surcharge));
}

export function getSectionAvailability(
  seats: SeatDefinition[],
  bookedSeats: string[],
): Record<TicketCategory, { total: number; booked: number; available: number }> {
  const bookedSet = new Set(bookedSeats);
  const result: Record<TicketCategory, { total: number; booked: number; available: number }> = {
    PREMIUM_BED: { total: 0, booked: 0, available: 0 },
    COUPLE_SOFA: { total: 0, booked: 0, available: 0 },
    RECLINER: { total: 0, booked: 0, available: 0 },
    NORMAL_CHAIR: { total: 0, booked: 0, available: 0 },
  };
  for (const seat of seats) {
    result[seat.category].total += 1;
    if (bookedSet.has(seat.code)) {
      result[seat.category].booked += 1;
    } else {
      result[seat.category].available += 1;
    }
  }
  return result;
}

export function validateSeatBookingRequest(
  showtime: Pick<ShowtimeInventory, 'capacity' | 'bookedSeats'>,
  allSeats: SeatDefinition[],
  input: {
    customerName: string;
    mobile: string;
    selectedSeatCodes: string[];
  },
): { valid: true; selectedSeats: SeatDefinition[] } | { valid: false; error: string } {
  const name = input.customerName.trim();
  const mobile = input.mobile.trim();

  if (name.length < 2 || name.length > 80) {
    return { valid: false, error: 'Please enter your full name (2 to 80 characters).' };
  }

  const digits = mobile.replace(/\D/g, '');
  if (!MOBILE_REGEX.test(mobile) || digits.length < 10 || digits.length > 13) {
    return { valid: false, error: 'Please enter a valid 10-digit mobile number.' };
  }

  const uniqueCodes = Array.from(new Set(input.selectedSeatCodes.map((c) => c.trim().toUpperCase())));
  if (uniqueCodes.length < 1) {
    return { valid: false, error: 'Select at least one seat on the theater map.' };
  }

  if (uniqueCodes.length > 20) {
    return { valid: false, error: 'Maximum 20 seats per booking.' };
  }

  const maxCap = Math.min(MAX_THEATER_CAPACITY, showtime.capacity || MAX_THEATER_CAPACITY);
  if (showtime.bookedSeats.length + uniqueCodes.length > maxCap) {
    return {
      valid: false,
      error: `This showtime has reached the ${maxCap}-member theater limit.`,
    };
  }

  const seatMap = new Map(allSeats.map((s) => [s.code.toUpperCase(), s]));
  const bookedSet = new Set(showtime.bookedSeats.map((c) => c.toUpperCase()));
  const selectedSeats: SeatDefinition[] = [];

  for (const code of uniqueCodes) {
    const def = seatMap.get(code);
    if (!def) {
      return { valid: false, error: `Seat ${code} does not exist in this auditorium.` };
    }
    if (bookedSet.has(code)) {
      return {
        valid: false,
        error: `Seat ${code} was just reserved by another guest. Please pick another seat.`,
      };
    }
    selectedSeats.push(def);
  }

  return { valid: true, selectedSeats };
}

export function getAvailableCounts(inv: Inventory): {
  premiumBedsAvailable: number;
  coupleSofasAvailable: number;
  reclinersAvailable: number;
  normalChairsAvailable: number;
  totalAvailable: number;
  totalCapacity: number;
} {
  const isLegacyDoc = inv.coupleSofasTotal === undefined && inv.reclinersTotal === undefined;
  const bedsTotal = isLegacyDoc ? 8 : inv.premiumBedsTotal;
  const coupleSofasTotal = inv.coupleSofasTotal ?? 10;
  const coupleSofasBooked = inv.coupleSofasBooked ?? 0;
  const reclinersTotal = inv.reclinersTotal ?? 12;
  const reclinersBooked = inv.reclinersBooked ?? 0;
  const chairsTotal = isLegacyDoc ? 30 : inv.normalChairsTotal;

  const premiumBedsAvailable = Math.max(0, bedsTotal - inv.premiumBedsBooked);
  const coupleSofasAvailable = Math.max(0, coupleSofasTotal - coupleSofasBooked);
  const reclinersAvailable = Math.max(0, reclinersTotal - reclinersBooked);
  const normalChairsAvailable = Math.max(0, chairsTotal - inv.normalChairsBooked);
  return {
    premiumBedsAvailable,
    coupleSofasAvailable,
    reclinersAvailable,
    normalChairsAvailable,
    totalAvailable:
      premiumBedsAvailable + coupleSofasAvailable + reclinersAvailable + normalChairsAvailable,
    totalCapacity: Math.min(
      MAX_THEATER_CAPACITY,
      bedsTotal + coupleSofasTotal + reclinersTotal + chairsTotal,
    ),
  };
}

export function calculateBookingTotal(
  inv: Pick<Inventory, 'premiumBedPrice' | 'normalChairPrice'>,
  premiumBedQty: number,
  normalChairQty: number,
): number {
  const pQty = Math.max(0, Math.floor(premiumBedQty));
  const nQty = Math.max(0, Math.floor(normalChairQty));
  return pQty * inv.premiumBedPrice + nQty * inv.normalChairPrice;
}

export function validateBookingRequest(
  inv: Inventory,
  input: {
    customerName: string;
    mobile: string;
    premiumBedQty: number;
    normalChairQty: number;
  },
): { valid: true } | { valid: false; error: string } {
  const name = input.customerName.trim();
  const mobile = input.mobile.trim();
  const pQty = Math.floor(input.premiumBedQty);
  const nQty = Math.floor(input.normalChairQty);

  if (name.length < 2 || name.length > 80) {
    return { valid: false, error: 'Please enter your full name (2 to 80 characters).' };
  }

  const digits = mobile.replace(/\D/g, '');
  if (!MOBILE_REGEX.test(mobile) || digits.length < 10 || digits.length > 13) {
    return { valid: false, error: 'Please enter a valid 10-digit mobile number.' };
  }

  if (pQty < 0 || nQty < 0) {
    return { valid: false, error: 'Quantities cannot be negative.' };
  }

  if (pQty + nQty < 1) {
    return { valid: false, error: 'Select at least one Premium Bed or Normal Chair.' };
  }

  if (pQty + nQty > 20) {
    return { valid: false, error: 'Maximum 20 tickets per booking.' };
  }

  const { premiumBedsAvailable, normalChairsAvailable } = getAvailableCounts(inv);
  if (pQty > premiumBedsAvailable) {
    return {
      valid: false,
      error:
        premiumBedsAvailable === 0
          ? 'Premium Beds are sold out.'
          : `Only ${premiumBedsAvailable} Premium Bed${premiumBedsAvailable === 1 ? '' : 's'} remaining.`,
    };
  }
  if (nQty > normalChairsAvailable) {
    return {
      valid: false,
      error:
        normalChairsAvailable === 0
          ? 'Normal Chairs are sold out.'
          : `Only ${normalChairsAvailable} Normal Chair${normalChairsAvailable === 1 ? '' : 's'} remaining.`,
    };
  }

  return { valid: true };
}

export function formatSeatLabel(category: TicketCategory, seatNumber: number): string {
  const padded = String(seatNumber).padStart(2, '0');
  if (category === 'PREMIUM_BED') return `Bed ${padded}`;
  if (category === 'COUPLE_SOFA') return `Sofa ${padded}`;
  if (category === 'RECLINER') return `Recliner ${padded}`;
  return `Chair ${padded}`;
}

export function allocateSeatLabels(
  inv: Inventory,
  premiumBedQty: number,
  normalChairQty: number,
): { category: TicketCategory; seatLabel: string; price: number }[] {
  const seats: { category: TicketCategory; seatLabel: string; price: number }[] = [];
  for (let i = 0; i < premiumBedQty; i++) {
    seats.push({
      category: 'PREMIUM_BED',
      seatLabel: formatSeatLabel('PREMIUM_BED', inv.premiumBedsBooked + i + 1),
      price: inv.premiumBedPrice,
    });
  }
  for (let i = 0; i < normalChairQty; i++) {
    seats.push({
      category: 'NORMAL_CHAIR',
      seatLabel: formatSeatLabel('NORMAL_CHAIR', inv.normalChairsBooked + i + 1),
      price: inv.normalChairPrice,
    });
  }
  return seats;
}

export function generateSecureToken(bytes = 24): string {
  const arr = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateReadableId(prefix: string): string {
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  const code = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${code}`;
}

export function evaluateTicketForScan(
  ticket: {
    status: TicketStatus;
    paymentStatus: 'PAY_AT_COUNTER' | 'PAID' | 'CANCELLED';
  },
  requirePaidBeforeEntry = false,
): 'ACCEPT' | 'ALREADY_USED' | 'CANCELLED_TICKET' | 'EXPIRED_TICKET' | 'UNPAID_TICKET' {
  if (ticket.status === 'USED') return 'ALREADY_USED';
  if (ticket.status === 'CANCELLED') return 'CANCELLED_TICKET';
  if (ticket.status === 'EXPIRED') return 'EXPIRED_TICKET';
  if (requirePaidBeforeEntry && ticket.paymentStatus !== 'PAID') return 'UNPAID_TICKET';
  return 'ACCEPT';
}

export function formatRupees(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

export function formatShowDate(dateStr: string): string {
  if (!dateStr) return 'TBA';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShowTime(timeStr: string): string {
  if (!timeStr) return 'TBA';
  const [hStr, mStr] = timeStr.split(':');
  const h = Number(hStr);
  const m = Number(mStr || 0);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return timeStr;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatTimestamp(ts: unknown): { date: string; time: string; combined: string } {
  let d: Date | null = null;
  if (ts instanceof Date) {
    d = ts;
  } else if (typeof ts === 'string' || typeof ts === 'number') {
    const parsed = new Date(ts);
    if (!Number.isNaN(parsed.getTime())) d = parsed;
  } else if (ts && typeof ts === 'object' && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    d = (ts as { toDate: () => Date }).toDate();
  }
  if (!d) return { date: '', time: '', combined: '—' };
  const date = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  return { date, time, combined: `${date} · ${time}` };
}

export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvDocument(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\n');
}

export function extractQrTokenFromScan(rawText: string): string {
  const trimmed = rawText.trim();
  const match = trimmed.match(/([a-f0-9]{32,96})/i);
  if (match) return match[1].toLowerCase();
  return trimmed;
}
