import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  allocateSeatLabels,
  buildShowtimeKey,
  buildTheaterSeats,
  CATEGORY_LABELS,
  evaluateTicketForScan,
  extractQrTokenFromScan,
  formatTimestamp,
  generateReadableId,
  generateSecureToken,
  getDynamicSeatSections,
  getScreenType,
  getSeatPrice,
  getTimeSlot,
  validateBookingRequest,
  validateSeatBookingRequest,
} from './cinemaRules';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  DEFAULT_INVENTORY,
  DEFAULT_MOVIES,
  DEFAULT_SHOW,
  MAX_THEATER_CAPACITY,
  type AdminRole,
  type AdminUserRecord,
  type BookingRecord,
  type GoogleSheetsStatus,
  type Inventory,
  type MovieRecord,
  type PaymentStatus,
  type ScanHistoryRecord,
  type ScanVerificationOutcome,
  type ScreenTypeId,
  type ShowConfig,
  type ShowtimeInventory,
  type SyncQueueRecord,
  type TicketPass,
  type TicketRecord,
  type TimeSlotId,
} from '../types/cinema';

const SHOW_DOC = 'current';
const INVENTORY_DOC = 'current';

// Local recent bookings cache strictly for customer convenience on Phone 1
const RECENT_PASSES_KEY = 'mini_cinema_recent_passes_v1';

export function saveRecentPassesLocally(passes: TicketPass[]): void {
  try {
    const existing = loadRecentPassesLocally();
    const map = new Map<string, TicketPass>();
    for (const p of [...passes, ...existing]) {
      map.set(p.shareToken, p);
    }
    localStorage.setItem(RECENT_PASSES_KEY, JSON.stringify(Array.from(map.values()).slice(0, 20)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadRecentPassesLocally(): TicketPass[] {
  try {
    const raw = localStorage.getItem(RECENT_PASSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function getUserRole(uid: string, email: string | null, emailVerified: boolean): Promise<AdminRole | null> {
  if (!emailVerified) return null;
  if (email === BOOTSTRAP_ADMIN_EMAIL) return 'ADMIN';
  try {
    const snap = await getDoc(doc(db, 'admin_users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as AdminUserRecord;
    if (!data.active) return null;
    return data.role;
  } catch {
    return null;
  }
}

export function subscribeShowAndInventory(
  onUpdate: (data: { show: ShowConfig; inventory: Inventory; initialized: boolean }) => void,
  onError?: (err: Error) => void,
): () => void {
  let latestShow: ShowConfig = DEFAULT_SHOW;
  let latestInventory: Inventory = DEFAULT_INVENTORY;
  let invExists = false;

  const emit = () => {
    onUpdate({ show: latestShow, inventory: latestInventory, initialized: invExists });
  };

  const unsubShow = onSnapshot(
    doc(db, 'shows', SHOW_DOC),
    (snap) => {
      if (snap.exists()) {
        latestShow = snap.data() as ShowConfig;
      }
      emit();
    },
    (err) => {
      console.error('Show listener error:', err);
      if (onError) onError(err);
    },
  );

  const unsubInv = onSnapshot(
    doc(db, 'inventory', INVENTORY_DOC),
    (snap) => {
      if (snap.exists()) {
        latestInventory = snap.data() as Inventory;
        invExists = true;
      } else {
        latestInventory = DEFAULT_INVENTORY;
        invExists = false;
      }
      emit();
    },
    (err) => {
      console.error('Inventory listener error:', err);
      if (onError) onError(err);
    },
  );

  return () => {
    unsubShow();
    unsubInv();
  };
}

export async function ensureDefaultConfigIfAdmin(): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const showRef = doc(db, 'shows', SHOW_DOC);
    const invRef = doc(db, 'inventory', INVENTORY_DOC);
    const [showSnap, invSnap] = await Promise.all([getDoc(showRef), getDoc(invRef)]);

    if (!showSnap.exists()) {
      await setDoc(showRef, {
        ...DEFAULT_SHOW,
        updatedAt: serverTimestamp(),
      });
    }
    if (!invSnap.exists()) {
      await setDoc(invRef, {
        ...DEFAULT_INVENTORY,
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingInv = invSnap.data() as Inventory;
      if (existingInv.coupleSofasTotal === undefined && existingInv.reclinersTotal === undefined) {
        await setDoc(invRef, {
          ...DEFAULT_INVENTORY,
          ...existingInv,
          premiumBedsTotal: Math.max(existingInv.premiumBedsBooked || 0, 8),
          coupleSofasTotal: 10,
          coupleSofasBooked: 0,
          coupleSofaPrice: 70,
          reclinersTotal: 12,
          reclinersBooked: 0,
          reclinerPrice: 60,
          normalChairsTotal: Math.max(existingInv.normalChairsBooked || 0, 30),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await ensureDefaultMoviesIfAdmin();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'shows/current');
  }
}

export function subscribeMovies(
  onUpdate: (movies: MovieRecord[]) => void,
  onError?: (err: Error) => void,
): () => void {
  return onSnapshot(
    query(collection(db, 'movies'), limit(30)),
    (snap) => {
      if (snap.empty) {
        onUpdate(DEFAULT_MOVIES);
        return;
      }
      const list = snap.docs.map((d) => d.data() as MovieRecord);
      onUpdate(list);
    },
    (err) => {
      console.error('Movies listener error:', err);
      onUpdate(DEFAULT_MOVIES);
      if (onError) onError(err);
    },
  );
}

export async function ensureDefaultMoviesIfAdmin(): Promise<void> {
  const existing = await getDocs(query(collection(db, 'movies'), limit(1)));
  if (!existing.empty) return;
  for (const movie of DEFAULT_MOVIES) {
    await setDoc(doc(db, 'movies', movie.movieId), {
      ...movie,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function saveMovieRecord(movie: MovieRecord): Promise<void> {
  const cleanId =
    movie.movieId
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || generateReadableId('MOV').toLowerCase();
  await setDoc(doc(db, 'movies', cleanId), {
    movieId: cleanId,
    title: movie.title.trim().slice(0, 100),
    tagline: movie.tagline.trim().slice(0, 220),
    genre: movie.genre.trim().slice(0, 80) || 'Feature Film',
    durationMins: Math.max(30, Math.min(300, Math.floor(movie.durationMins || 120))),
    language: movie.language.trim().slice(0, 60) || 'English',
    rating: movie.rating.trim().slice(0, 16) || 'UA',
    posterUrl: (movie.posterUrl || DEFAULT_MOVIES[0].posterUrl).trim().slice(0, 400),
    active: Boolean(movie.active),
    featured: Boolean(movie.featured),
    supportedScreens:
      movie.supportedScreens && movie.supportedScreens.length > 0
        ? movie.supportedScreens.slice(0, 4)
        : ['STANDARD'],
    updatedAt: serverTimestamp(),
  });
}

export async function deleteMovieRecord(movieId: string): Promise<void> {
  const { deleteDoc } = await import('firebase/firestore');
  await deleteDoc(doc(db, 'movies', movieId));
}

export function subscribeShowtimeInventory(
  showtimeKey: string,
  defaults: {
    movieId: string;
    movieTitle: string;
    screenId: ScreenTypeId;
    showDate: string;
    timeSlot: TimeSlotId;
    showTime: string;
  },
  onUpdate: (data: ShowtimeInventory) => void,
): () => void {
  return onSnapshot(
    doc(db, 'showtimes', showtimeKey),
    (snap) => {
      if (snap.exists()) {
        onUpdate(snap.data() as ShowtimeInventory);
      } else {
        onUpdate({
          showtimeKey,
          ...defaults,
          capacity: MAX_THEATER_CAPACITY,
          bookedSeats: [],
        });
      }
    },
    () => {
      onUpdate({
        showtimeKey,
        ...defaults,
        capacity: MAX_THEATER_CAPACITY,
        bookedSeats: [],
      });
    },
  );
}

/**
 * Atomic seat-map booking transaction for live movies, screen types, and morning/afternoon/evening/night slots.
 * Hard-enforces the 60-member theater limit and guarantees two guests cannot reserve the exact same seat.
 */
export async function createSeatBooking(input: {
  movie: MovieRecord;
  screenId: ScreenTypeId;
  showDate: string;
  timeSlot: TimeSlotId;
  selectedSeatCodes: string[];
  customerName: string;
  mobile: string;
  inventoryConfig?: Inventory;
}): Promise<{
  bookingId: string;
  totalAmount: number;
  passes: TicketPass[];
  show: ShowConfig;
}> {
  const screen = getScreenType(input.screenId);
  const slot = getTimeSlot(input.timeSlot);
  const showtimeKey = buildShowtimeKey(input.movie.movieId, input.screenId, input.showDate, input.timeSlot);
  const showtimeRef = doc(db, 'showtimes', showtimeKey);
  const sections = getDynamicSeatSections(input.inventoryConfig || DEFAULT_INVENTORY);
  const allSeats = buildTheaterSeats(sections);

  const customerId = generateReadableId('CST');
  const bookingId = generateReadableId('BKG');
  const trimmedName = input.customerName.trim();
  const trimmedMobile = input.mobile.trim();
  const venue = `${screen.name} · Mini Cinema`;
  const activeShow: ShowConfig = {
    showId: showtimeKey,
    title: input.movie.title,
    subtitle: input.movie.tagline,
    showDate: input.showDate,
    showTime: slot.time,
    venue,
  };

  let createdPasses: TicketPass[] = [];
  let computedTotal = 0;
  const syncEventsPayload: {
    eventId: string;
    entityType: 'BOOKING' | 'TICKET';
    entityId: string;
    payload: Record<string, unknown>;
  }[] = [];

  try {
    await runTransaction(db, async (tx) => {
      const stSnap = await tx.get(showtimeRef);
      const currentSt: ShowtimeInventory = stSnap.exists()
        ? (stSnap.data() as ShowtimeInventory)
        : {
            showtimeKey,
            movieId: input.movie.movieId,
            movieTitle: input.movie.title,
            screenId: input.screenId,
            showDate: input.showDate,
            timeSlot: input.timeSlot,
            showTime: slot.time,
            capacity: MAX_THEATER_CAPACITY,
            bookedSeats: [],
          };

      const check = validateSeatBookingRequest(currentSt, allSeats, {
        customerName: trimmedName,
        mobile: trimmedMobile,
        selectedSeatCodes: input.selectedSeatCodes,
      });
      if (!check.valid) {
        throw new Error(check.error);
      }

      const selectedSeats = check.selectedSeats;
      const newCodes = selectedSeats.map((s) => s.code);
      const nextBookedSeats = [...currentSt.bookedSeats, ...newCodes];

      const qty = {
        PREMIUM_BED: 0,
        COUPLE_SOFA: 0,
        RECLINER: 0,
        NORMAL_CHAIR: 0,
      };
      computedTotal = 0;
      for (const s of selectedSeats) {
        qty[s.category] += 1;
        computedTotal += getSeatPrice(s, input.screenId);
      }

      const nowParts = formatTimestamp(new Date().toISOString());

      // Atomically lock seats inside /showtimes/{showtimeKey} (capped at 60 members)
      if (stSnap.exists()) {
        tx.update(showtimeRef, {
          bookedSeats: nextBookedSeats,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(showtimeRef, {
          showtimeKey,
          movieId: input.movie.movieId,
          movieTitle: input.movie.title.slice(0, 120),
          screenId: input.screenId,
          showDate: input.showDate,
          timeSlot: input.timeSlot,
          showTime: slot.time,
          capacity: MAX_THEATER_CAPACITY,
          bookedSeats: nextBookedSeats,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'customers', customerId), {
        customerId,
        name: trimmedName,
        mobile: trimmedMobile,
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'bookings', bookingId), {
        bookingId,
        customerId,
        customerName: trimmedName,
        mobile: trimmedMobile,
        showId: showtimeKey,
        showTitle: input.movie.title.slice(0, 120),
        showDate: input.showDate,
        showTime: slot.time,
        movieId: input.movie.movieId,
        screenId: input.screenId,
        screenLabel: screen.name,
        timeSlot: input.timeSlot,
        timeSlotLabel: slot.label,
        showtimeKey,
        seatCodes: newCodes,
        premiumBedQty: qty.PREMIUM_BED,
        coupleSofaQty: qty.COUPLE_SOFA,
        reclinerQty: qty.RECLINER,
        normalChairQty: qty.NORMAL_CHAIR,
        totalTickets: selectedSeats.length,
        totalAmount: computedTotal,
        paymentStatus: 'PAY_AT_COUNTER',
        bookingStatus: 'CONFIRMED',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const bookingSyncEventId = generateReadableId('SYN');
      const bookingPayload = {
        bookingId,
        customerName: trimmedName,
        mobile: trimmedMobile,
        bookingDate: nowParts.combined,
        showDate: input.showDate,
        showTime: `${slot.label} (${slot.displayTime})`,
        premiumBedQty: qty.PREMIUM_BED,
        normalChairQty: qty.NORMAL_CHAIR,
        totalTickets: selectedSeats.length,
        totalAmount: computedTotal,
        paymentStatus: 'PAY_AT_COUNTER',
        bookingStatus: 'CONFIRMED',
      };
      tx.set(doc(db, 'sync_queue', bookingSyncEventId), {
        eventId: bookingSyncEventId,
        entityType: 'BOOKING',
        entityId: bookingId,
        payload: bookingPayload,
        status: 'PENDING',
        attempts: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      syncEventsPayload.push({
        eventId: bookingSyncEventId,
        entityType: 'BOOKING',
        entityId: bookingId,
        payload: bookingPayload,
      });

      const passes: TicketPass[] = [];
      for (const seat of selectedSeats) {
        const ticketId = generateReadableId('TKT');
        const qrToken = generateSecureToken(24);
        const shareToken = generateSecureToken(24);
        const seatPrice = getSeatPrice(seat, input.screenId);
        const seatLabel = `${seat.code} · ${CATEGORY_LABELS[seat.category]}`;

        tx.set(doc(db, 'tickets', ticketId), {
          ticketId,
          bookingId,
          qrToken,
          shareToken,
          customerName: trimmedName,
          mobile: trimmedMobile,
          category: seat.category,
          seatLabel,
          seatCode: seat.code,
          price: seatPrice,
          showTitle: input.movie.title.slice(0, 120),
          showDate: input.showDate,
          showTime: slot.time,
          movieId: input.movie.movieId,
          screenLabel: screen.name,
          timeSlotLabel: slot.label,
          showtimeKey,
          status: 'UNUSED',
          paymentStatus: 'PAY_AT_COUNTER',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'qr_tokens', qrToken), {
          qrToken,
          ticketId,
          bookingId,
          status: 'UNUSED',
          updatedAt: serverTimestamp(),
        });

        const passData: TicketPass = {
          shareToken,
          ticketId,
          bookingId,
          qrToken,
          holderName: trimmedName,
          category: seat.category,
          seatLabel,
          price: seatPrice,
          showTitle: input.movie.title.slice(0, 120),
          showDate: input.showDate,
          showTime: slot.time,
          venue,
          screenLabel: screen.name,
          timeSlotLabel: slot.label,
          status: 'UNUSED',
          paymentStatus: 'PAY_AT_COUNTER',
        };
        tx.set(doc(db, 'ticket_passes', shareToken), {
          ...passData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        passes.push(passData);

        const ticketSyncEventId = generateReadableId('SYN');
        const ticketPayload = {
          ticketId,
          bookingId,
          customerName: trimmedName,
          category: seat.category,
          categoryLabel: `${CATEGORY_LABELS[seat.category]} (${seat.code})`,
          price: seatPrice,
          status: 'UNUSED',
          generatedDate: nowParts.combined,
          scanDate: '',
          cancellationStatus: 'ACTIVE',
        };
        tx.set(doc(db, 'sync_queue', ticketSyncEventId), {
          eventId: ticketSyncEventId,
          entityType: 'TICKET',
          entityId: ticketId,
          payload: ticketPayload,
          status: 'PENDING',
          attempts: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        syncEventsPayload.push({
          eventId: ticketSyncEventId,
          entityType: 'TICKET',
          entityId: ticketId,
          payload: ticketPayload,
        });
      }

      createdPasses = passes;
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, 'bookings');
  }

  saveRecentPassesLocally(createdPasses);

  void fetch('/api/sheets/sync-booking', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ events: syncEventsPayload }),
  }).catch(() => {
    // Queue stays PENDING for Admin retry
  });

  return {
    bookingId,
    totalAmount: computedTotal,
    passes: createdPasses,
    show: activeShow,
  };
}

export function subscribeTicketPass(
  shareToken: string,
  onUpdate: (pass: TicketPass | null) => void,
  onError?: (err: Error) => void,
): () => void {
  return onSnapshot(
    doc(db, 'ticket_passes', shareToken),
    (snap) => {
      onUpdate(snap.exists() ? (snap.data() as TicketPass) : null);
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

/**
 * Atomic booking transaction preventing simultaneous overbooking & negative inventory.
 * Generates unique booking ID, unique ticket IDs, and cryptographically unpredictable QR tokens.
 */
export async function createBooking(input: {
  customerName: string;
  mobile: string;
  premiumBedQty: number;
  normalChairQty: number;
}): Promise<{
  bookingId: string;
  totalAmount: number;
  passes: TicketPass[];
  show: ShowConfig;
}> {
  const invRef = doc(db, 'inventory', INVENTORY_DOC);
  const showRef = doc(db, 'shows', SHOW_DOC);

  const customerId = generateReadableId('CST');
  const bookingId = generateReadableId('BKG');
  const pQty = Math.max(0, Math.floor(input.premiumBedQty));
  const nQty = Math.max(0, Math.floor(input.normalChairQty));
  const trimmedName = input.customerName.trim();
  const trimmedMobile = input.mobile.trim();

  let createdPasses: TicketPass[] = [];
  let computedTotal = 0;
  let activeShow: ShowConfig = DEFAULT_SHOW;
  const syncEventsPayload: {
    eventId: string;
    entityType: 'BOOKING' | 'TICKET' | 'INVENTORY';
    entityId: string;
    payload: Record<string, unknown>;
  }[] = [];

  try {
    await runTransaction(db, async (tx) => {
      const [invSnap, showSnap] = await Promise.all([tx.get(invRef), tx.get(showRef)]);
      if (!invSnap.exists()) {
        throw new Error(
          'The screening inventory has not been initialized yet. Please ask the administrator to sign in once at /admin.',
        );
      }

      const currentInv = invSnap.data() as Inventory;
      const currentShow = showSnap.exists() ? (showSnap.data() as ShowConfig) : DEFAULT_SHOW;
      activeShow = currentShow;

      const check = validateBookingRequest(currentInv, {
        customerName: trimmedName,
        mobile: trimmedMobile,
        premiumBedQty: pQty,
        normalChairQty: nQty,
      });
      if (!check.valid) {
        throw new Error(check.error);
      }

      const nextBedsBooked = currentInv.premiumBedsBooked + pQty;
      const nextChairsBooked = currentInv.normalChairsBooked + nQty;
      if (nextBedsBooked > currentInv.premiumBedsTotal || nextChairsBooked > currentInv.normalChairsTotal) {
        throw new Error('Selected seats are no longer available. Please adjust your quantity.');
      }

      const totalTickets = pQty + nQty;
      computedTotal = pQty * currentInv.premiumBedPrice + nQty * currentInv.normalChairPrice;
      const seats = allocateSeatLabels(currentInv, pQty, nQty);
      const nowIso = new Date().toISOString();
      const nowParts = formatTimestamp(nowIso);

      // Update inventory atomically
      tx.update(invRef, {
        premiumBedsBooked: nextBedsBooked,
        normalChairsBooked: nextChairsBooked,
        updatedAt: serverTimestamp(),
      });

      // Store isolated customer record
      tx.set(doc(db, 'customers', customerId), {
        customerId,
        name: trimmedName,
        mobile: trimmedMobile,
        createdAt: serverTimestamp(),
      });

      // Create booking document
      tx.set(doc(db, 'bookings', bookingId), {
        bookingId,
        customerId,
        customerName: trimmedName,
        mobile: trimmedMobile,
        showId: currentShow.showId,
        showTitle: currentShow.title,
        showDate: currentShow.showDate,
        showTime: currentShow.showTime,
        premiumBedQty: pQty,
        normalChairQty: nQty,
        totalTickets,
        totalAmount: computedTotal,
        paymentStatus: 'PAY_AT_COUNTER',
        bookingStatus: 'CONFIRMED',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const bookingSyncEventId = generateReadableId('SYN');
      const bookingPayload = {
        bookingId,
        customerName: trimmedName,
        mobile: trimmedMobile,
        bookingDate: nowParts.combined,
        showDate: currentShow.showDate,
        showTime: currentShow.showTime,
        premiumBedQty: pQty,
        normalChairQty: nQty,
        totalTickets,
        totalAmount: computedTotal,
        paymentStatus: 'PAY_AT_COUNTER',
        bookingStatus: 'CONFIRMED',
      };
      tx.set(doc(db, 'sync_queue', bookingSyncEventId), {
        eventId: bookingSyncEventId,
        entityType: 'BOOKING',
        entityId: bookingId,
        payload: bookingPayload,
        status: 'PENDING',
        attempts: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      syncEventsPayload.push({
        eventId: bookingSyncEventId,
        entityType: 'BOOKING',
        entityId: bookingId,
        payload: bookingPayload,
      });

      const passes: TicketPass[] = [];
      for (const seat of seats) {
        const ticketId = generateReadableId('TKT');
        const qrToken = generateSecureToken(24);
        const shareToken = generateSecureToken(24);

        tx.set(doc(db, 'tickets', ticketId), {
          ticketId,
          bookingId,
          qrToken,
          shareToken,
          customerName: trimmedName,
          mobile: trimmedMobile,
          category: seat.category,
          seatLabel: seat.seatLabel,
          price: seat.price,
          showTitle: currentShow.title,
          showDate: currentShow.showDate,
          showTime: currentShow.showTime,
          status: 'UNUSED',
          paymentStatus: 'PAY_AT_COUNTER',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'qr_tokens', qrToken), {
          qrToken,
          ticketId,
          bookingId,
          status: 'UNUSED',
          updatedAt: serverTimestamp(),
        });

        const passData: TicketPass = {
          shareToken,
          ticketId,
          bookingId,
          qrToken,
          holderName: trimmedName,
          category: seat.category,
          seatLabel: seat.seatLabel,
          price: seat.price,
          showTitle: currentShow.title,
          showDate: currentShow.showDate,
          showTime: currentShow.showTime,
          venue: currentShow.venue,
          status: 'UNUSED',
          paymentStatus: 'PAY_AT_COUNTER',
        };
        tx.set(doc(db, 'ticket_passes', shareToken), {
          ...passData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        passes.push(passData);

        // Queue ticket row sync WITHOUT any secret qrToken/shareToken
        const ticketSyncEventId = generateReadableId('SYN');
        const ticketPayload = {
          ticketId,
          bookingId,
          customerName: trimmedName,
          category: seat.category,
          categoryLabel: CATEGORY_LABELS[seat.category],
          price: seat.price,
          status: 'UNUSED',
          generatedDate: nowParts.combined,
          scanDate: '',
          cancellationStatus: 'ACTIVE',
        };
        tx.set(doc(db, 'sync_queue', ticketSyncEventId), {
          eventId: ticketSyncEventId,
          entityType: 'TICKET',
          entityId: ticketId,
          payload: ticketPayload,
          status: 'PENDING',
          attempts: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        syncEventsPayload.push({
          eventId: ticketSyncEventId,
          entityType: 'TICKET',
          entityId: ticketId,
          payload: ticketPayload,
        });
      }

      // Queue inventory updates for both categories
      const bedInvId = generateReadableId('SYN');
      const bedInvPayload = {
        categoryName: 'Premium Bed',
        totalCapacity: currentInv.premiumBedsTotal,
        bookedQuantity: nextBedsBooked,
        usedQuantity: 0,
        availableQuantity: Math.max(0, currentInv.premiumBedsTotal - nextBedsBooked),
        ticketPrice: currentInv.premiumBedPrice,
        lastUpdated: nowParts.combined,
      };
      tx.set(doc(db, 'sync_queue', bedInvId), {
        eventId: bedInvId,
        entityType: 'INVENTORY',
        entityId: 'PREMIUM_BED',
        payload: bedInvPayload,
        status: 'PENDING',
        attempts: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      syncEventsPayload.push({
        eventId: bedInvId,
        entityType: 'INVENTORY',
        entityId: 'PREMIUM_BED',
        payload: bedInvPayload,
      });

      const chairInvId = generateReadableId('SYN');
      const chairInvPayload = {
        categoryName: 'Normal Chair',
        totalCapacity: currentInv.normalChairsTotal,
        bookedQuantity: nextChairsBooked,
        usedQuantity: 0,
        availableQuantity: Math.max(0, currentInv.normalChairsTotal - nextChairsBooked),
        ticketPrice: currentInv.normalChairPrice,
        lastUpdated: nowParts.combined,
      };
      tx.set(doc(db, 'sync_queue', chairInvId), {
        eventId: chairInvId,
        entityType: 'INVENTORY',
        entityId: 'NORMAL_CHAIR',
        payload: chairInvPayload,
        status: 'PENDING',
        attempts: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      syncEventsPayload.push({
        eventId: chairInvId,
        entityType: 'INVENTORY',
        entityId: 'NORMAL_CHAIR',
        payload: chairInvPayload,
      });

      createdPasses = passes;
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, 'bookings');
  }

  saveRecentPassesLocally(createdPasses);

  // Best-effort non-blocking server sync to Google Sheets (Firestore remains authoritative)
  void fetch('/api/sheets/sync-booking', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ events: syncEventsPayload }),
  }).catch(() => {
    // Queue entries remain PENDING in Firestore for retry by Admin
  });

  return {
    bookingId,
    totalAmount: computedTotal,
    passes: createdPasses,
    show: activeShow,
  };
}

/**
 * Atomic QR scan & redemption transaction.
 * Guarantees two simultaneous scans on different devices can NEVER both succeed.
 */
export async function verifyAndRedeemTicket(
  rawScannedValue: string,
  options?: { requirePaid?: boolean },
): Promise<ScanVerificationOutcome> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    return {
      accepted: false,
      code: 'ERROR',
      title: 'STAFF SIGN-IN REQUIRED',
      subtitle: 'AUTHENTICATION NEEDED',
      detail: 'Sign in with an authorized staff or admin account to verify tickets.',
    };
  }

  const staffUid = user.uid;
  const staffEmail = user.email;
  const extracted = extractQrTokenFromScan(rawScannedValue);
  const scanEventId = generateReadableId('SCN');
  const nowParts = formatTimestamp(new Date());

  const recordRejectedScan = async (
    ticketId: string,
    bookingId: string,
    customerName: string,
    reason: string,
  ) => {
    try {
      await setDoc(doc(db, 'scan_history', scanEventId), {
        scanEventId,
        ticketId: ticketId.slice(0, 64),
        bookingId: bookingId.slice(0, 64),
        customerName: customerName.slice(0, 80),
        result: 'REJECTED',
        reason: reason.slice(0, 120),
        staffUid,
        staffEmail,
        scannedAt: serverTimestamp(),
      });

      const scanSyncId = generateReadableId('SYN');
      const scanPayload = {
        scanEventId,
        ticketId,
        bookingId,
        customerName,
        scanResult: reason,
        rejectionReason: reason,
        scanDate: nowParts.date,
        scanTime: nowParts.time,
        staffAccount: staffEmail,
      };
      await setDoc(doc(db, 'sync_queue', scanSyncId), {
        eventId: scanSyncId,
        entityType: 'SCAN',
        entityId: scanEventId,
        payload: scanPayload,
        status: 'PENDING',
        attempts: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      void flushSingleSyncBatch([{ eventId: scanSyncId, entityType: 'SCAN', entityId: scanEventId, payload: scanPayload }]);
    } catch {
      // Never block rejection feedback if audit write hits a transient network drop
    }
  };

  // Resolve target ticketId via O(1) qr_tokens index OR direct manual Ticket ID
  let resolvedTicketId = extracted;
  try {
    if (/^[a-f0-9]{32,96}$/i.test(extracted)) {
      const tokSnap = await getDoc(doc(db, 'qr_tokens', extracted.toLowerCase()));
      if (!tokSnap.exists()) {
        await recordRejectedScan('UNKNOWN', '', '', 'REJECTED — INVALID TICKET');
        return {
          accepted: false,
          code: 'INVALID_TICKET',
          title: 'INVALID TICKET',
          subtitle: 'ENTRY REJECTED',
          detail: 'This QR code was not found in the active cinema database.',
          scanEventId,
        };
      }
      resolvedTicketId = (tokSnap.data() as { ticketId: string }).ticketId;
    } else {
      resolvedTicketId = extracted.toUpperCase();
    }
  } catch (err) {
    return {
      accepted: false,
      code: 'ERROR',
      title: 'VERIFICATION ERROR',
      subtitle: 'RETRY SCAN',
      detail: err instanceof Error ? err.message : 'Unable to reach verification database.',
    };
  }

  let outcome: ScanVerificationOutcome = {
    accepted: false,
    code: 'INVALID_TICKET',
    title: 'INVALID TICKET',
    subtitle: 'ENTRY REJECTED',
    detail: 'Ticket record could not be found.',
    scanEventId,
  };
  let pendingSyncEvents: {
    eventId: string;
    entityType: 'TICKET' | 'SCAN';
    entityId: string;
    payload: Record<string, unknown>;
  }[] = [];

  try {
    await runTransaction(db, async (tx) => {
      const ticketRef = doc(db, 'tickets', resolvedTicketId);
      const ticketSnap = await tx.get(ticketRef);

      if (!ticketSnap.exists()) {
        outcome = {
          accepted: false,
          code: 'INVALID_TICKET',
          title: 'INVALID TICKET',
          subtitle: 'ENTRY REJECTED',
          detail: 'No ticket matches this code or Ticket ID.',
          scanEventId,
        };
        tx.set(doc(db, 'scan_history', scanEventId), {
          scanEventId,
          ticketId: resolvedTicketId.slice(0, 64),
          bookingId: '',
          customerName: '',
          result: 'REJECTED',
          reason: 'REJECTED — INVALID TICKET',
          staffUid,
          staffEmail,
          scannedAt: serverTimestamp(),
        });
        return;
      }

      const ticket = ticketSnap.data() as TicketRecord;
      const decision = evaluateTicketForScan(ticket, Boolean(options?.requirePaid));

      if (decision !== 'ACCEPT') {
        const mapped: Record<
          Exclude<typeof decision, 'ACCEPT'>,
          { code: ScanVerificationOutcome['code']; title: string; detail: string; reason: string }
        > = {
          ALREADY_USED: {
            code: 'ALREADY_USED',
            title: 'TICKET ALREADY USED',
            detail: 'This ticket has already been scanned.',
            reason: 'REJECTED — ALREADY USED',
          },
          CANCELLED_TICKET: {
            code: 'CANCELLED_TICKET',
            title: 'CANCELLED TICKET',
            detail: 'This ticket was cancelled by an administrator.',
            reason: 'REJECTED — CANCELLED TICKET',
          },
          EXPIRED_TICKET: {
            code: 'EXPIRED_TICKET',
            title: 'EXPIRED TICKET',
            detail: 'This ticket is no longer valid for entry.',
            reason: 'REJECTED — EXPIRED TICKET',
          },
          UNPAID_TICKET: {
            code: 'UNPAID_TICKET',
            title: 'UNPAID TICKET',
            detail: 'Payment must be marked paid before entry.',
            reason: 'REJECTED — UNPAID TICKET',
          },
        };
        const info = mapped[decision];
        const prevScanParts = formatTimestamp(ticket.scannedAt);

        tx.set(doc(db, 'scan_history', scanEventId), {
          scanEventId,
          ticketId: ticket.ticketId,
          bookingId: ticket.bookingId,
          customerName: ticket.customerName,
          result: 'REJECTED',
          reason: info.reason,
          staffUid,
          staffEmail,
          scannedAt: serverTimestamp(),
        });

        const scanSyncId = generateReadableId('SYN');
        const scanPayload = {
          scanEventId,
          ticketId: ticket.ticketId,
          bookingId: ticket.bookingId,
          customerName: ticket.customerName,
          scanResult: info.reason,
          rejectionReason: info.reason,
          scanDate: nowParts.date,
          scanTime: nowParts.time,
          staffAccount: staffEmail,
        };
        tx.set(doc(db, 'sync_queue', scanSyncId), {
          eventId: scanSyncId,
          entityType: 'SCAN',
          entityId: scanEventId,
          payload: scanPayload,
          status: 'PENDING',
          attempts: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pendingSyncEvents = [
          { eventId: scanSyncId, entityType: 'SCAN', entityId: scanEventId, payload: scanPayload },
        ];

        outcome = {
          accepted: false,
          code: info.code,
          title: info.title,
          subtitle: 'ENTRY REJECTED',
          detail: info.detail,
          scanEventId,
          ticket: {
            ticketId: ticket.ticketId,
            bookingId: ticket.bookingId,
            customerName: ticket.customerName,
            category: ticket.category,
            seatLabel: ticket.seatLabel,
            price: ticket.price,
            scannedAtText: ticket.scannedAt ? prevScanParts.combined : undefined,
            scannedByEmail: ticket.scannedByEmail,
          },
        };
        return;
      }

      // Atomically transition ticket UNUSED -> USED
      tx.update(ticketRef, {
        status: 'USED',
        scannedAt: serverTimestamp(),
        scannedByUid: staffUid,
        scannedByEmail: staffEmail,
        updatedAt: serverTimestamp(),
      });

      tx.update(doc(db, 'qr_tokens', ticket.qrToken), {
        status: 'USED',
        updatedAt: serverTimestamp(),
      });

      tx.update(doc(db, 'ticket_passes', ticket.shareToken), {
        status: 'USED',
        scannedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'scan_history', scanEventId), {
        scanEventId,
        ticketId: ticket.ticketId,
        bookingId: ticket.bookingId,
        customerName: ticket.customerName,
        result: 'ACCEPTED',
        reason: 'ACCEPTED',
        staffUid,
        staffEmail,
        scannedAt: serverTimestamp(),
      });

      const genParts = formatTimestamp(ticket.createdAt);
      const tktSyncId = generateReadableId('SYN');
      const tktPayload = {
        ticketId: ticket.ticketId,
        bookingId: ticket.bookingId,
        customerName: ticket.customerName,
        category: ticket.category,
        categoryLabel: CATEGORY_LABELS[ticket.category],
        price: ticket.price,
        status: 'USED',
        generatedDate: genParts.combined,
        scanDate: nowParts.combined,
        cancellationStatus: 'ACTIVE',
      };
      tx.set(doc(db, 'sync_queue', tktSyncId), {
        eventId: tktSyncId,
        entityType: 'TICKET',
        entityId: ticket.ticketId,
        payload: tktPayload,
        status: 'PENDING',
        attempts: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const scanSyncId = generateReadableId('SYN');
      const scanPayload = {
        scanEventId,
        ticketId: ticket.ticketId,
        bookingId: ticket.bookingId,
        customerName: ticket.customerName,
        scanResult: 'ACCEPTED',
        rejectionReason: '',
        scanDate: nowParts.date,
        scanTime: nowParts.time,
        staffAccount: staffEmail,
      };
      tx.set(doc(db, 'sync_queue', scanSyncId), {
        eventId: scanSyncId,
        entityType: 'SCAN',
        entityId: scanEventId,
        payload: scanPayload,
        status: 'PENDING',
        attempts: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      pendingSyncEvents = [
        { eventId: tktSyncId, entityType: 'TICKET', entityId: ticket.ticketId, payload: tktPayload },
        { eventId: scanSyncId, entityType: 'SCAN', entityId: scanEventId, payload: scanPayload },
      ];

      outcome = {
        accepted: true,
        code: 'CONFIRMED',
        title: 'TICKET CONFIRMED',
        subtitle: 'ENTRY PERMITTED',
        detail: 'This ticket has been successfully verified.',
        scanEventId,
        ticket: {
          ticketId: ticket.ticketId,
          bookingId: ticket.bookingId,
          customerName: ticket.customerName,
          category: ticket.category,
          seatLabel: ticket.seatLabel,
          price: ticket.price,
          scannedAtText: nowParts.combined,
          scannedByEmail: staffEmail,
        },
      };
    });
  } catch (err) {
    console.error('Redemption transaction failed:', err);
    return {
      accepted: false,
      code: 'ERROR',
      title: 'VERIFICATION ERROR',
      subtitle: 'PLEASE RETRY',
      detail: err instanceof Error ? err.message : 'Transaction conflict detected. Scan again.',
    };
  }

  if (pendingSyncEvents.length > 0) {
    void flushSingleSyncBatch(pendingSyncEvents);
  }

  return outcome;
}

async function flushSingleSyncBatch(
  events: {
    eventId: string;
    entityType: 'BOOKING' | 'TICKET' | 'SCAN' | 'INVENTORY';
    entityId: string;
    payload: Record<string, unknown>;
  }[],
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/sheets/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ events }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as {
      results?: { eventId: string; ok: boolean; error?: string }[];
    };
    const results = data.results || [];
    for (const r of results) {
      if (r.ok) {
        await updateDoc(doc(db, 'sync_queue', r.eventId), {
          status: 'SYNCED',
          attempts: 1,
          syncedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'sync_queue', r.eventId), {
          lastError: (r.error || 'Sync failed').slice(0, 260),
          attempts: 1,
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (results.some((r) => r.ok)) {
      await setDoc(doc(db, 'sync_meta', 'google_sheets'), {
        status: 'CONNECTED',
        lastSyncedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Leaves items PENDING for next Admin Sync Now retry
  }
}

export async function fetchAdminDashboardData(): Promise<{
  bookings: BookingRecord[];
  tickets: TicketRecord[];
  scans: ScanHistoryRecord[];
  pendingSyncs: SyncQueueRecord[];
  staffUsers: AdminUserRecord[];
  lastSyncedAt: unknown | null;
}> {
  const [bookingsSnap, ticketsSnap, scansSnap, pendingSnap, staffSnap, metaSnap] = await Promise.all([
    getDocs(query(collection(db, 'bookings'), orderBy('createdAt', 'desc'), limit(150))),
    getDocs(query(collection(db, 'tickets'), orderBy('createdAt', 'desc'), limit(300))),
    getDocs(query(collection(db, 'scan_history'), orderBy('scannedAt', 'desc'), limit(200))),
    getDocs(query(collection(db, 'sync_queue'), where('status', '==', 'PENDING'), limit(100))),
    getDocs(query(collection(db, 'admin_users'), limit(50))),
    getDoc(doc(db, 'sync_meta', 'google_sheets')),
  ]);

  return {
    bookings: bookingsSnap.docs.map((d) => d.data() as BookingRecord),
    tickets: ticketsSnap.docs.map((d) => d.data() as TicketRecord),
    scans: scansSnap.docs.map((d) => d.data() as ScanHistoryRecord),
    pendingSyncs: pendingSnap.docs.map((d) => d.data() as SyncQueueRecord),
    staffUsers: staffSnap.docs.map((d) => d.data() as AdminUserRecord),
    lastSyncedAt: metaSnap.exists() ? metaSnap.data()?.lastSyncedAt ?? null : null,
  };
}

export async function cancelTicket(ticketId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('Admin authentication required.');
  const adminEmail = user.email;
  const nowParts = formatTimestamp(new Date());
  const syncEvents: {
    eventId: string;
    entityType: 'TICKET' | 'INVENTORY';
    entityId: string;
    payload: Record<string, unknown>;
  }[] = [];

  await runTransaction(db, async (tx) => {
    const ticketRef = doc(db, 'tickets', ticketId);
    const invRef = doc(db, 'inventory', INVENTORY_DOC);
    const [ticketSnap, invSnap] = await Promise.all([tx.get(ticketRef), tx.get(invRef)]);
    if (!ticketSnap.exists()) throw new Error('Ticket not found.');
    const ticket = ticketSnap.data() as TicketRecord;
    if (ticket.status !== 'UNUSED') {
      throw new Error(`Cannot cancel a ticket with status ${ticket.status}.`);
    }

    let stRef: ReturnType<typeof doc> | null = null;
    let stSnap: Awaited<ReturnType<typeof tx.get>> | null = null;
    if (ticket.showtimeKey && ticket.seatCode) {
      stRef = doc(db, 'showtimes', ticket.showtimeKey);
      stSnap = await tx.get(stRef);
    }

    tx.update(ticketRef, {
      status: 'CANCELLED',
      cancelledAt: serverTimestamp(),
      cancelledByEmail: adminEmail,
      updatedAt: serverTimestamp(),
    });
    tx.update(doc(db, 'qr_tokens', ticket.qrToken), {
      status: 'CANCELLED',
      updatedAt: serverTimestamp(),
    });
    tx.update(doc(db, 'ticket_passes', ticket.shareToken), {
      status: 'CANCELLED',
      updatedAt: serverTimestamp(),
    });

    if (stRef && stSnap) {
      if (stSnap.exists()) {
        const stData = stSnap.data() as ShowtimeInventory;
        const remainingSeats = (stData.bookedSeats || []).filter((c) => c !== ticket.seatCode);
        tx.update(stRef, {
          bookedSeats: remainingSeats,
          updatedAt: serverTimestamp(),
        });
      }
    } else if (invSnap.exists()) {
      const inv = invSnap.data() as Inventory;
      const nextBeds =
        ticket.category === 'PREMIUM_BED'
          ? Math.max(0, inv.premiumBedsBooked - 1)
          : inv.premiumBedsBooked;
      const nextChairs =
        ticket.category === 'NORMAL_CHAIR'
          ? Math.max(0, inv.normalChairsBooked - 1)
          : inv.normalChairsBooked;
      tx.update(invRef, {
        premiumBedsBooked: nextBeds,
        normalChairsBooked: nextChairs,
        updatedAt: serverTimestamp(),
      });

      const invSyncId = generateReadableId('SYN');
      const isBed = ticket.category === 'PREMIUM_BED';
      const invPayload = {
        categoryName: CATEGORY_LABELS[ticket.category],
        totalCapacity: isBed ? inv.premiumBedsTotal : inv.normalChairsTotal,
        bookedQuantity: isBed ? nextBeds : nextChairs,
        usedQuantity: 0,
        availableQuantity: Math.max(
          0,
          (isBed ? inv.premiumBedsTotal : inv.normalChairsTotal) - (isBed ? nextBeds : nextChairs),
        ),
        ticketPrice: isBed ? inv.premiumBedPrice : inv.normalChairPrice,
        lastUpdated: nowParts.combined,
      };
      tx.set(doc(db, 'sync_queue', invSyncId), {
        eventId: invSyncId,
        entityType: 'INVENTORY',
        entityId: ticket.category,
        payload: invPayload,
        status: 'PENDING',
        attempts: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      syncEvents.push({
        eventId: invSyncId,
        entityType: 'INVENTORY',
        entityId: ticket.category,
        payload: invPayload,
      });
    }

    const tktSyncId = generateReadableId('SYN');
    const tktPayload = {
      ticketId: ticket.ticketId,
      bookingId: ticket.bookingId,
      customerName: ticket.customerName,
      category: ticket.category,
      categoryLabel: CATEGORY_LABELS[ticket.category],
      price: ticket.price,
      status: 'CANCELLED',
      generatedDate: formatTimestamp(ticket.createdAt).combined,
      scanDate: '',
      cancellationStatus: 'CANCELLED',
    };
    tx.set(doc(db, 'sync_queue', tktSyncId), {
      eventId: tktSyncId,
      entityType: 'TICKET',
      entityId: ticket.ticketId,
      payload: tktPayload,
      status: 'PENDING',
      attempts: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    syncEvents.push({
      eventId: tktSyncId,
      entityType: 'TICKET',
      entityId: ticket.ticketId,
      payload: tktPayload,
    });
  });

  if (syncEvents.length > 0) {
    void flushSingleSyncBatch(syncEvents);
  }
}

export async function updateTicketPaymentStatus(
  ticket: TicketRecord,
  paymentStatus: PaymentStatus,
): Promise<void> {
  await updateDoc(doc(db, 'tickets', ticket.ticketId), {
    paymentStatus,
    updatedAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'ticket_passes', ticket.shareToken), {
    paymentStatus,
    updatedAt: serverTimestamp(),
  });
}

export async function updateBookingPaymentStatus(
  booking: BookingRecord,
  paymentStatus: PaymentStatus,
): Promise<void> {
  await updateDoc(doc(db, 'bookings', booking.bookingId), {
    paymentStatus,
    updatedAt: serverTimestamp(),
  });
}

export async function saveInventorySettings(settings: {
  premiumBedsTotal: number;
  premiumBedPrice: number;
  coupleSofasTotal: number;
  coupleSofaPrice: number;
  reclinersTotal: number;
  reclinerPrice: number;
  normalChairsTotal: number;
  normalChairPrice: number;
}): Promise<void> {
  const sum =
    Math.floor(settings.premiumBedsTotal) +
    Math.floor(settings.coupleSofasTotal) +
    Math.floor(settings.reclinersTotal) +
    Math.floor(settings.normalChairsTotal);
  if (sum > MAX_THEATER_CAPACITY) {
    throw new Error(
      `Total auditorium seats (${sum}) cannot exceed the ${MAX_THEATER_CAPACITY}-member theater limit.`,
    );
  }

  const invRef = doc(db, 'inventory', INVENTORY_DOC);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(invRef);
    const current = snap.exists() ? (snap.data() as Inventory) : DEFAULT_INVENTORY;
    if (settings.premiumBedsTotal < current.premiumBedsBooked) {
      throw new Error(
        `Cannot reduce Premium Bed capacity below ${current.premiumBedsBooked} already booked.`,
      );
    }
    const sofasBooked = current.coupleSofasBooked ?? 0;
    if (settings.coupleSofasTotal < sofasBooked) {
      throw new Error(
        `Cannot reduce Couple Sofa capacity below ${sofasBooked} already booked.`,
      );
    }
    const reclinersBooked = current.reclinersBooked ?? 0;
    if (settings.reclinersTotal < reclinersBooked) {
      throw new Error(
        `Cannot reduce Recliner capacity below ${reclinersBooked} already booked.`,
      );
    }
    if (settings.normalChairsTotal < current.normalChairsBooked) {
      throw new Error(
        `Cannot reduce Normal Chair capacity below ${current.normalChairsBooked} already booked.`,
      );
    }
    tx.set(invRef, {
      ...current,
      premiumBedsTotal: Math.floor(settings.premiumBedsTotal),
      premiumBedPrice: Math.floor(settings.premiumBedPrice),
      coupleSofasTotal: Math.floor(settings.coupleSofasTotal),
      coupleSofaPrice: Math.floor(settings.coupleSofaPrice),
      reclinersTotal: Math.floor(settings.reclinersTotal),
      reclinerPrice: Math.floor(settings.reclinerPrice),
      normalChairsTotal: Math.floor(settings.normalChairsTotal),
      normalChairPrice: Math.floor(settings.normalChairPrice),
      updatedAt: serverTimestamp(),
    });
  });
}

export async function saveShowSettings(show: Omit<ShowConfig, 'showId' | 'updatedAt'>): Promise<void> {
  await setDoc(doc(db, 'shows', SHOW_DOC), {
    showId: SHOW_DOC,
    title: show.title.trim(),
    subtitle: show.subtitle.trim(),
    showDate: show.showDate,
    showTime: show.showTime,
    venue: show.venue.trim(),
    updatedAt: serverTimestamp(),
  });
}

export async function fetchGoogleSheetsStatus(): Promise<GoogleSheetsStatus> {
  const user = auth.currentUser;
  if (!user) {
    return {
      connected: false,
      status: 'DISCONNECTED',
      spreadsheetId: null,
      spreadsheetUrl: null,
      spreadsheetTitle: null,
      serviceAccountEmail: null,
      missingSecrets: [],
      message: 'Sign in required.',
    };
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/sheets/status', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    return {
      connected: false,
      status: 'ERROR',
      spreadsheetId: null,
      spreadsheetUrl: null,
      spreadsheetTitle: null,
      serviceAccountEmail: null,
      missingSecrets: [],
      message: 'Unable to check Google Sheets connection status.',
    };
  }
  return (await res.json()) as GoogleSheetsStatus;
}

export async function syncPendingRecordsToSheets(
  pendingEvents: SyncQueueRecord[],
): Promise<{ syncedCount: number; failedCount: number; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { syncedCount: 0, failedCount: 0, error: 'Not signed in.' };
  if (pendingEvents.length === 0) return { syncedCount: 0, failedCount: 0 };

  const idToken = await user.getIdToken();
  const res = await fetch('/api/sheets/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      events: pendingEvents.map((ev) => ({
        eventId: ev.eventId,
        entityType: ev.entityType,
        entityId: ev.entityId,
        payload: ev.payload,
      })),
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return { syncedCount: 0, failedCount: pendingEvents.length, error: errText.slice(0, 200) };
  }

  const data = (await res.json()) as {
    results: { eventId: string; ok: boolean; error?: string }[];
    syncedCount: number;
    failedCount: number;
  };

  for (const r of data.results || []) {
    const existing = pendingEvents.find((p) => p.eventId === r.eventId);
    const nextAttempts = (existing?.attempts || 0) + 1;
    if (r.ok) {
      await updateDoc(doc(db, 'sync_queue', r.eventId), {
        status: 'SYNCED',
        attempts: nextAttempts,
        syncedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'sync_queue', r.eventId), {
        attempts: nextAttempts,
        lastError: (r.error || 'Sheets API error').slice(0, 260),
        updatedAt: serverTimestamp(),
      });
    }
  }

  if (data.syncedCount > 0) {
    await setDoc(doc(db, 'sync_meta', 'google_sheets'), {
      status: 'CONNECTED',
      lastSyncedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else if (data.failedCount > 0) {
    const firstErr = data.results.find((r) => !r.ok)?.error || 'Sync failed';
    await setDoc(doc(db, 'sync_meta', 'google_sheets'), {
      status: 'ERROR',
      lastError: firstErr.slice(0, 260),
      updatedAt: serverTimestamp(),
    });
  }

  return { syncedCount: data.syncedCount, failedCount: data.failedCount };
}
