import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateSeatLabels,
  buildCsvDocument,
  buildShowtimeKey,
  buildTheaterSeats,
  calculateBookingTotal,
  evaluateTicketForScan,
  extractQrTokenFromScan,
  generateReadableId,
  generateSecureToken,
  getCurrentTimePeriod,
  getSeatPrice,
  getSectionAvailability,
  validateBookingRequest,
  validateSeatBookingRequest,
} from './cinemaRules';
import { DEFAULT_INVENTORY, DEFAULT_SEAT_SECTIONS, MAX_THEATER_CAPACITY } from '../types/cinema';

test('Test 1 & 2: calculates exact pricing for Premium Bed (₹50) and Normal Chair (₹30)', () => {
  assert.equal(calculateBookingTotal(DEFAULT_INVENTORY, 1, 0), 50);
  assert.equal(calculateBookingTotal(DEFAULT_INVENTORY, 0, 1), 30);
  assert.equal(calculateBookingTotal(DEFAULT_INVENTORY, 2, 3), 190);
});

test('Test 5: generates unique unpredictable QR tokens and readable IDs', () => {
  const tokenA = generateSecureToken(24);
  const tokenB = generateSecureToken(24);
  assert.equal(tokenA.length, 48);
  assert.match(tokenA, /^[a-f0-9]{48}$/);
  assert.notEqual(tokenA, tokenB);

  const bkg = generateReadableId('BKG');
  const tkt = generateReadableId('TKT');
  assert.match(bkg, /^BKG-\d{4}-[A-F0-9]{8}$/);
  assert.match(tkt, /^TKT-\d{4}-[A-F0-9]{8}$/);
});

test('Test 6: rejects booking exceeding available capacity or invalid inputs', () => {
  const fullBeds = validateBookingRequest(
    { ...DEFAULT_INVENTORY, premiumBedsBooked: 8 },
    { customerName: 'Aarav', mobile: '9876543210', premiumBedQty: 1, normalChairQty: 0 },
  );
  assert.equal(fullBeds.valid, false);

  const tooManyChairs = validateBookingRequest(
    { ...DEFAULT_INVENTORY, normalChairsTotal: 10, normalChairsBooked: 9 },
    { customerName: 'Aarav', mobile: '9876543210', premiumBedQty: 0, normalChairQty: 2 },
  );
  assert.equal(tooManyChairs.valid, false);

  const badPhone = validateBookingRequest(DEFAULT_INVENTORY, {
    customerName: 'Aarav',
    mobile: '123',
    premiumBedQty: 1,
    normalChairQty: 0,
  });
  assert.equal(badPhone.valid, false);
});

test('theater seating map caps exactly at 60 members across 4 realistic sections', () => {
  const seats = buildTheaterSeats(DEFAULT_SEAT_SECTIONS);
  assert.equal(seats.length, MAX_THEATER_CAPACITY);
  assert.equal(seats.length, 60);

  const counts = getSectionAvailability(seats, ['B1', 'S3', 'R5', 'C12']);
  assert.equal(counts.PREMIUM_BED.total, 8);
  assert.equal(counts.PREMIUM_BED.available, 7);
  assert.equal(counts.COUPLE_SOFA.total, 10);
  assert.equal(counts.COUPLE_SOFA.available, 9);
  assert.equal(counts.RECLINER.total, 12);
  assert.equal(counts.RECLINER.available, 11);
  assert.equal(counts.NORMAL_CHAIR.total, 30);
  assert.equal(counts.NORMAL_CHAIR.available, 29);

  // Screen surcharges apply cleanly
  const bed = seats.find((s) => s.code === 'B1')!;
  assert.equal(getSeatPrice(bed, 'STANDARD'), 50);
  assert.equal(getSeatPrice(bed, 'LASER_4K'), 60);
  assert.equal(getSeatPrice(bed, 'DOLBY_ATMOS'), 70);
  assert.equal(getSeatPrice(bed, 'OPEN_AIR'), 65);
});

test('validates interactive seat reservations and prevents double booking & >60 limit', () => {
  const seats = buildTheaterSeats(DEFAULT_SEAT_SECTIONS);
  const ok = validateSeatBookingRequest(
    { capacity: 60, bookedSeats: ['B1', 'C1'] },
    seats,
    { customerName: 'Riya Sharma', mobile: '9876543210', selectedSeatCodes: ['B2', 'S1'] },
  );
  assert.equal(ok.valid, true);
  if (ok.valid) assert.equal(ok.selectedSeats.length, 2);

  const duplicate = validateSeatBookingRequest(
    { capacity: 60, bookedSeats: ['B1'] },
    seats,
    { customerName: 'Riya Sharma', mobile: '9876543210', selectedSeatCodes: ['B1'] },
  );
  assert.equal(duplicate.valid, false);

  const over60 = validateSeatBookingRequest(
    { capacity: 60, bookedSeats: seats.slice(0, 60).map((s) => s.code) },
    seats,
    { customerName: 'Riya Sharma', mobile: '9876543210', selectedSeatCodes: ['C30'] },
  );
  assert.equal(over60.valid, false);
});

test('groups showtimes accurately by morning, afternoon, evening, and night', () => {
  assert.equal(getCurrentTimePeriod(9), 'MORNING');
  assert.equal(getCurrentTimePeriod(14), 'AFTERNOON');
  assert.equal(getCurrentTimePeriod(19), 'EVENING');
  assert.equal(getCurrentTimePeriod(22), 'NIGHT');

  const key = buildShowtimeKey('midnight-express', 'DOLBY_ATMOS', '2026-12-25', 'EVENING');
  assert.equal(key, 'midnight-express_DOLBY_ATMOS_20261225_EVENING');
});

test('allocates sequential bed and chair labels from current booked count', () => {
  const allocated = allocateSeatLabels(
    { ...DEFAULT_INVENTORY, premiumBedsBooked: 2, normalChairsBooked: 5 },
    2,
    1,
  );
  assert.deepEqual(
    allocated.map((s) => s.seatLabel),
    ['Bed 03', 'Bed 04', 'Chair 06'],
  );
});

test('Test 3 & 4: evaluates ticket scan states accurately', () => {
  assert.equal(evaluateTicketForScan({ status: 'UNUSED', paymentStatus: 'PAY_AT_COUNTER' }), 'ACCEPT');
  assert.equal(evaluateTicketForScan({ status: 'UNUSED', paymentStatus: 'PAY_AT_COUNTER' }, true), 'UNPAID_TICKET');
  assert.equal(evaluateTicketForScan({ status: 'USED', paymentStatus: 'PAID' }), 'ALREADY_USED');
  assert.equal(evaluateTicketForScan({ status: 'CANCELLED', paymentStatus: 'CANCELLED' }), 'CANCELLED_TICKET');
  assert.equal(evaluateTicketForScan({ status: 'EXPIRED', paymentStatus: 'PAID' }), 'EXPIRED_TICKET');
});

test('escapes CSV formula injection and builds clean CSV', () => {
  const csv = buildCsvDocument(['Name', 'Note'], [['=CMD|1', 'Safe, "value"']]);
  assert.equal(csv, 'Name,Note\n\'=CMD|1,"Safe, ""value"""');
});

test('extracts hex QR token cleanly from raw code or URL', () => {
  const tok = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718';
  assert.equal(extractQrTokenFromScan(tok), tok);
  assert.equal(extractQrTokenFromScan(`https://example.com/ticket/${tok}`), tok);
  assert.equal(extractQrTokenFromScan('TKT-2026-ABCDEF12'), 'TKT-2026-ABCDEF12');
});
