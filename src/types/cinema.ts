export type TicketCategory = 'PREMIUM_BED' | 'NORMAL_CHAIR';
export type TicketStatus = 'UNUSED' | 'USED' | 'CANCELLED' | 'EXPIRED';
export type PaymentStatus = 'PAY_AT_COUNTER' | 'PAID' | 'CANCELLED';
export type BookingStatus = 'CONFIRMED' | 'CANCELLED';
export type ScanResultType = 'ACCEPTED' | 'REJECTED';
export type AdminRole = 'ADMIN' | 'STAFF';
export type SyncEntityType = 'BOOKING' | 'TICKET' | 'SCAN' | 'INVENTORY';
export type SyncStatus = 'PENDING' | 'SYNCED' | 'FAILED';

export interface ShowConfig {
  showId: string;
  title: string;
  subtitle: string;
  showDate: string; // YYYY-MM-DD
  showTime: string; // e.g. "21:00"
  venue: string;
  updatedAt?: unknown;
}

export interface Inventory {
  showId: string;
  premiumBedsTotal: number;
  premiumBedsBooked: number;
  premiumBedPrice: number;
  normalChairsTotal: number;
  normalChairsBooked: number;
  normalChairPrice: number;
  updatedAt?: unknown;
}

export interface BookingRecord {
  bookingId: string;
  customerId: string;
  customerName: string;
  mobile: string;
  showId: string;
  showTitle: string;
  showDate: string;
  showTime: string;
  premiumBedQty: number;
  normalChairQty: number;
  totalTickets: number;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TicketRecord {
  ticketId: string;
  bookingId: string;
  qrToken: string;
  shareToken: string;
  customerName: string;
  mobile: string;
  category: TicketCategory;
  seatLabel: string;
  price: number;
  showTitle: string;
  showDate: string;
  showTime: string;
  status: TicketStatus;
  paymentStatus: PaymentStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
  scannedAt?: unknown;
  scannedByUid?: string;
  scannedByEmail?: string;
  cancelledAt?: unknown;
  cancelledByEmail?: string;
}

/** Public non-PII pass shown on Phone 1 and linked from confirmation screen. */
export interface TicketPass {
  shareToken: string;
  ticketId: string;
  bookingId: string;
  qrToken: string;
  holderName: string;
  category: TicketCategory;
  seatLabel: string;
  price: number;
  showTitle: string;
  showDate: string;
  showTime: string;
  venue: string;
  status: TicketStatus;
  paymentStatus: PaymentStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
  scannedAt?: unknown;
}

export interface ScanHistoryRecord {
  scanEventId: string;
  ticketId: string;
  bookingId: string;
  customerName: string;
  result: ScanResultType;
  reason: string;
  staffUid: string;
  staffEmail: string;
  scannedAt?: unknown;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  updatedAt?: unknown;
}

export interface SyncQueueRecord {
  eventId: string;
  entityType: SyncEntityType;
  entityId: string;
  payload: Record<string, unknown>;
  status: SyncStatus;
  attempts: number;
  lastError?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  syncedAt?: unknown;
}

export interface GoogleSheetsStatus {
  connected: boolean;
  status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR';
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  spreadsheetTitle: string | null;
  serviceAccountEmail: string | null;
  missingSecrets: string[];
  message: string;
}

export interface ScanVerificationOutcome {
  accepted: boolean;
  code:
    | 'CONFIRMED'
    | 'ALREADY_USED'
    | 'INVALID_TICKET'
    | 'CANCELLED_TICKET'
    | 'UNPAID_TICKET'
    | 'EXPIRED_TICKET'
    | 'ERROR';
  title: string;
  subtitle: string;
  detail: string;
  ticket?: {
    ticketId: string;
    bookingId: string;
    customerName: string;
    category: TicketCategory;
    seatLabel: string;
    price: number;
    scannedAtText?: string;
    scannedByEmail?: string;
  };
  scanEventId?: string;
}

export const DEFAULT_SHOW: ShowConfig = {
  showId: 'current',
  title: 'Evening Screening',
  subtitle: 'A curated late-night feature in our hostel screening room.',
  showDate: new Date().toISOString().slice(0, 10),
  showTime: '21:00',
  venue: 'Mini Cinema — Hostel Lounge',
};

export const DEFAULT_INVENTORY: Inventory = {
  showId: 'current',
  premiumBedsTotal: 8,
  premiumBedsBooked: 0,
  premiumBedPrice: 50,
  normalChairsTotal: 10,
  normalChairsBooked: 0,
  normalChairPrice: 30,
};

export const BOOTSTRAP_ADMIN_EMAIL = 'vittalkadam904@gmail.com';
