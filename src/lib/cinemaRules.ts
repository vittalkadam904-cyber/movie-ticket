import type { Inventory, TicketCategory, TicketStatus } from '../types/cinema';

export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  PREMIUM_BED: 'Premium Bed',
  NORMAL_CHAIR: 'Normal Chair',
};

export const MOBILE_REGEX = /^[0-9+\-\s]{10,15}$/;
export const ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export function getAvailableCounts(inv: Inventory): {
  premiumBedsAvailable: number;
  normalChairsAvailable: number;
  totalAvailable: number;
  totalCapacity: number;
} {
  const premiumBedsAvailable = Math.max(0, inv.premiumBedsTotal - inv.premiumBedsBooked);
  const normalChairsAvailable = Math.max(0, inv.normalChairsTotal - inv.normalChairsBooked);
  return {
    premiumBedsAvailable,
    normalChairsAvailable,
    totalAvailable: premiumBedsAvailable + normalChairsAvailable,
    totalCapacity: inv.premiumBedsTotal + inv.normalChairsTotal,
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
  return category === 'PREMIUM_BED' ? `Bed ${padded}` : `Chair ${padded}`;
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
  // Accept raw hex token OR URL ending with /ticket/<token> or ?token=<token>
  const match = trimmed.match(/([a-f0-9]{32,96})/i);
  if (match) return match[1].toLowerCase();
  return trimmed;
}
