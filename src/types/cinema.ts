export type TicketCategory =
  | 'PREMIUM_BED'
  | 'COUPLE_SOFA'
  | 'RECLINER'
  | 'NORMAL_CHAIR';

export type ScreenTypeId =
  | 'STANDARD'
  | 'LASER_4K'
  | 'DOLBY_ATMOS'
  | 'OPEN_AIR';

export type TimeSlotId = 'MORNING' | 'AFTERNOON' | 'EVENING' | 'NIGHT';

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
  showTime: string; // e.g. "21:30"
  venue: string;
  updatedAt?: unknown;
}

export interface MovieRecord {
  movieId: string;
  title: string;
  tagline: string;
  genre: string;
  durationMins: number;
  language: string;
  rating: string; // e.g. "UA", "U", "PG-13"
  posterUrl: string;
  active: boolean;
  featured: boolean;
  supportedScreens: ScreenTypeId[];
  updatedAt?: unknown;
}

export interface ScreenTypeOption {
  id: ScreenTypeId;
  shortName: string;
  name: string;
  hallLabel: string;
  description: string;
  features: string[];
  capacity: number;
  priceMultiplier: number; // e.g. 0, +10, +20? Keep exact surcharge in INR for clarity!
  surcharge: number; // Added per seat in INR
  allowedSlots: TimeSlotId[];
}

export interface TimeSlotOption {
  id: TimeSlotId;
  label: string; // e.g. "Morning Show"
  period: string; // "Morning" | "Afternoon" | "Evening" | "Night"
  time: string; // "10:30"
  displayTime: string; // "10:30 AM"
  description: string;
}

export interface SeatSectionConfig {
  category: TicketCategory;
  label: string;
  shortLabel: string;
  prefix: string;
  rowLabel: string;
  totalSeats: number;
  perRow: number;
  basePrice: number;
  description: string;
}

export interface SeatDefinition {
  code: string; // e.g. "B1", "S4", "R7", "C15"
  label: string; // e.g. "Bed B1", "Sofa S4"
  category: TicketCategory;
  rowIndex: number;
  seatNumber: number;
  basePrice: number;
}

export interface ShowtimeInventory {
  showtimeKey: string;
  movieId: string;
  movieTitle: string;
  screenId: ScreenTypeId;
  showDate: string;
  timeSlot: TimeSlotId;
  showTime: string;
  capacity: number; // Hard max 60
  bookedSeats: string[];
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
  coupleSofasTotal?: number;
  coupleSofasBooked?: number;
  coupleSofaPrice?: number;
  reclinersTotal?: number;
  reclinersBooked?: number;
  reclinerPrice?: number;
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
  coupleSofaQty?: number;
  reclinerQty?: number;
  movieId?: string;
  screenId?: ScreenTypeId;
  screenLabel?: string;
  timeSlot?: TimeSlotId;
  timeSlotLabel?: string;
  showtimeKey?: string;
  seatCodes?: string[];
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
  seatCode?: string;
  price: number;
  showTitle: string;
  showDate: string;
  showTime: string;
  movieId?: string;
  screenLabel?: string;
  timeSlotLabel?: string;
  showtimeKey?: string;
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
  screenLabel?: string;
  timeSlotLabel?: string;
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

export const MAX_THEATER_CAPACITY = 60;

export const SCREEN_TYPES: ScreenTypeOption[] = [
  {
    id: 'STANDARD',
    shortName: 'Standard HD',
    name: 'Screen 1 · Standard HD Lounge',
    hallLabel: 'Screen 1',
    description: 'Intimate hostel screening room with warm acoustics and soft wool panels.',
    features: ['1080p HD', 'Stereo Warm Mix', '60 Seats'],
    capacity: 60,
    priceMultiplier: 1,
    surcharge: 0,
    allowedSlots: ['MORNING', 'AFTERNOON', 'EVENING', 'NIGHT'],
  },
  {
    id: 'LASER_4K',
    shortName: '4K Laser',
    name: 'Screen 2 · 4K Laser Projection',
    hallLabel: 'Screen 2',
    description: 'High-contrast 4K laser projection tuned for crisp shadows and natural colour.',
    features: ['4K Laser', 'HDR Contrast', '60 Seats'],
    capacity: 60,
    priceMultiplier: 1,
    surcharge: 10,
    allowedSlots: ['MORNING', 'AFTERNOON', 'EVENING', 'NIGHT'],
  },
  {
    id: 'DOLBY_ATMOS',
    shortName: 'Dolby Atmos',
    name: 'Screen 3 · Dolby Atmos Suite',
    hallLabel: 'Screen 3',
    description: 'Multi-channel overhead surround sound inside an acoustically isolated lounge.',
    features: ['Spatial Audio', '4K Digital', '60 Seats'],
    capacity: 60,
    priceMultiplier: 1,
    surcharge: 20,
    allowedSlots: ['AFTERNOON', 'EVENING', 'NIGHT'],
  },
  {
    id: 'OPEN_AIR',
    shortName: 'Rooftop Open Air',
    name: 'Screen 4 · Rooftop Open Air',
    hallLabel: 'Screen 4',
    description: 'Night-sky terrace cinema with a wide matte canvas and quiet evening breeze.',
    features: ['Open Air', 'Evening & Night', '60 Seats'],
    capacity: 60,
    priceMultiplier: 1,
    surcharge: 15,
    allowedSlots: ['EVENING', 'NIGHT'],
  },
];

export const TIME_SLOTS: TimeSlotOption[] = [
  {
    id: 'MORNING',
    label: 'Morning Show',
    period: 'Morning',
    time: '10:30',
    displayTime: '10:30 AM',
    description: 'Quiet daytime matinee',
  },
  {
    id: 'AFTERNOON',
    label: 'Afternoon Show',
    period: 'Afternoon',
    time: '14:30',
    displayTime: '2:30 PM',
    description: 'Midday feature screening',
  },
  {
    id: 'EVENING',
    label: 'Evening Show',
    period: 'Evening',
    time: '18:30',
    displayTime: '6:30 PM',
    description: 'Prime golden-hour show',
  },
  {
    id: 'NIGHT',
    label: 'Night Show',
    period: 'Night',
    time: '21:30',
    displayTime: '9:30 PM',
    description: 'Late-night lounge screening',
  },
];

export const DEFAULT_SEAT_SECTIONS: SeatSectionConfig[] = [
  {
    category: 'PREMIUM_BED',
    label: 'Premium Bed',
    shortLabel: 'Bed',
    prefix: 'B',
    rowLabel: 'Front Row · Beds',
    totalSeats: 8,
    perRow: 4,
    basePrice: 50,
    description: 'Tailored full-length daybed lounge for unobstructed screen sightlines.',
  },
  {
    category: 'COUPLE_SOFA',
    label: 'Couple Sofa',
    shortLabel: 'Sofa',
    prefix: 'S',
    rowLabel: 'Row C · Lounge Sofas',
    totalSeats: 10,
    perRow: 5,
    basePrice: 70,
    description: 'Deep-cushioned two-seater linen sofa positioned in the sweet spot.',
  },
  {
    category: 'RECLINER',
    label: 'Recliner',
    shortLabel: 'Recliner',
    prefix: 'R',
    rowLabel: 'Row D · Recliners',
    totalSeats: 12,
    perRow: 6,
    basePrice: 60,
    description: 'Wide ergonomic reclining seats with generous legroom.',
  },
  {
    category: 'NORMAL_CHAIR',
    label: 'Normal Chair',
    shortLabel: 'Chair',
    prefix: 'C',
    rowLabel: 'Rows E–G · Classic Chairs',
    totalSeats: 30,
    perRow: 10,
    basePrice: 30,
    description: 'Classic upholstered cinema seating with clear tiered viewing.',
  },
];

export const DEFAULT_MOVIES: MovieRecord[] = [
  {
    movieId: 'midnight-express',
    title: 'The Midnight Express',
    tagline: 'One quiet carriage across the misty hills before dawn.',
    genre: 'Drama · Mystery',
    durationMins: 128,
    language: 'English / Hindi Sub',
    rating: 'UA',
    posterUrl: '/src/assets/images/movie_midnight_express_1798201503394.jpg',
    active: true,
    featured: true,
    supportedScreens: ['STANDARD', 'LASER_4K', 'DOLBY_ATMOS', 'OPEN_AIR'],
  },
  {
    movieId: 'horizon-drift',
    title: 'Horizon Drift',
    tagline: 'A coastal keeper listening to the tide at the edge of evening.',
    genre: 'Sci-Fi · Quiet Thriller',
    durationMins: 116,
    language: 'English / Subtitles',
    rating: 'U',
    posterUrl: '/src/assets/images/movie_horizon_drift_1798201505026.jpg',
    active: true,
    featured: false,
    supportedScreens: ['STANDARD', 'LASER_4K', 'DOLBY_ATMOS'],
  },
  {
    movieId: 'paper-lanterns',
    title: 'Paper Lanterns',
    tagline: 'Letters left beneath warm courtyard lamps after the rain.',
    genre: 'Romance · Indie',
    durationMins: 109,
    language: 'Hindi / English Sub',
    rating: 'U',
    posterUrl: '/src/assets/images/movie_paper_lanterns_1798201505398.jpg',
    active: true,
    featured: false,
    supportedScreens: ['STANDARD', 'LASER_4K', 'OPEN_AIR'],
  },
];

export const DEFAULT_SHOW: ShowConfig = {
  showId: 'current',
  title: 'The Midnight Express',
  subtitle: 'A curated feature screening in our 60-seat mini cinema.',
  showDate: new Date().toISOString().slice(0, 10),
  showTime: '18:30',
  venue: 'Mini Cinema — Hostel Lounge',
};

export const DEFAULT_INVENTORY: Inventory = {
  showId: 'current',
  premiumBedsTotal: 8,
  premiumBedsBooked: 0,
  premiumBedPrice: 50,
  coupleSofasTotal: 10,
  coupleSofasBooked: 0,
  coupleSofaPrice: 70,
  reclinersTotal: 12,
  reclinersBooked: 0,
  reclinerPrice: 60,
  normalChairsTotal: 30,
  normalChairsBooked: 0,
  normalChairPrice: 30,
};

export const BOOTSTRAP_ADMIN_EMAIL = 'vittalkadam904@gmail.com';
