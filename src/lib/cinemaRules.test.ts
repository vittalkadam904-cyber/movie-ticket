import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateSeatLabels,
  buildCsvDocument,
  calculateBookingTotal,
  escapeCsvCell,
  evaluateTicketForScan,
  extractQrTokenFromScan,
  generateReadableId,
  generateSecureToken,
  getAvailableCounts,
  validateBookingRequest,
} from './cinemaRules';
import type { Inventory } from '../types/cinema';

const baseInventory: Inventory = {
  showId: 'current',
  premiumBedsTotal: 8,
  premiumBedsBooked: 0,
  premiumBedPrice: 50,
  normalChairsTotal: 10,
  normalChairsBooked: 0,
  normalChairPrice: 30,
};

test('Test 1 & 2: calculates exact pricing for Premium Bed (₹50) and Normal Chair (₹30)', () => {
  assert.equal(calculateBookingTotal(baseInventory, 1, 0), 50);
  assert.equal(calculateBookingTotal(baseInventory, 0, 1), 30);
  assert.equal(calculateBookingTotal(baseInventory, 2, 3), 190);
  assert.equal(calculateBookingTotal(baseInventory, -1, 2), 60);
});

test('Test 5: generates unique unpredictable QR tokens and readable IDs', () => {
  const tokenA = generateSecureToken(24);
  const tokenB = generateSecureToken(24);
  assert.equal(tokenA.length, 48);
  assert.notEqual(tokenA, tokenB);

  const idA = generateReadableId('MC');
  const idB = generateReadableId('MC');
  assert.match(idA, /^MC-\d{4}-[A-F0-9]{8}$/);
  assert.notEqual(idA, idB);
});

test('Test 6: rejects booking exceeding available capacity or invalid inputs', () => {
  const almostFull: Inventory = { ...baseInventory, premiumBedsBooked: 7, normalChairsBooked: 10 };
  assert.deepEqual(getAvailableCounts(almostFull), {
    premiumBedsAvailable: 1,
    normalChairsAvailable: 0,
    totalAvailable: 1,
    totalCapacity: 18,
  });

  const overBed = validateBookingRequest(almostFull, {
    customerName: 'Aarav Mehta',
    mobile: '9876543210',
    premiumBedQty: 2,
    normalChairQty: 0,
  });
  assert.equal(overBed.valid, false);

  const soldOutChair = validateBookingRequest(almostFull, {
    customerName: 'Aarav Mehta',
    mobile: '9876543210',
    premiumBedQty: 0,
    normalChairQty: 1,
  });
  assert.equal(soldOutChair.valid, false);

  const validSingle = validateBookingRequest(almostFull, {
    customerName: 'Aarav Mehta',
    mobile: '9876543210',
    premiumBedQty: 1,
    normalChairQty: 0,
  });
  assert.equal(validSingle.valid, true);
});

test('allocates sequential bed and chair labels from current booked count', () => {
  const inv: Inventory = { ...baseInventory, premiumBedsBooked: 3, normalChairsBooked: 5 };
  const seats = allocateSeatLabels(inv, 2, 1);
  assert.deepEqual(seats, [
    { category: 'PREMIUM_BED', seatLabel: 'Bed 04', price: 50 },
    { category: 'PREMIUM_BED', seatLabel: 'Bed 05', price: 50 },
    { category: 'NORMAL_CHAIR', seatLabel: 'Chair 06', price: 30 },
  ]);
});

test('Test 3 & 4: evaluates ticket scan states accurately', () => {
  assert.equal(evaluateTicketForScan({ status: 'UNUSED', paymentStatus: 'PAY_AT_COUNTER' }, false), 'ACCEPT');
  assert.equal(evaluateTicketForScan({ status: 'USED', paymentStatus: 'PAID' }, false), 'ALREADY_USED');
  assert.equal(evaluateTicketForScan({ status: 'CANCELLED', paymentStatus: 'CANCELLED' }, false), 'CANCELLED_TICKET');
  assert.equal(evaluateTicketForScan({ status: 'EXPIRED', paymentStatus: 'PAY_AT_COUNTER' }, false), 'EXPIRED_TICKET');
  assert.equal(evaluateTicketForScan({ status: 'UNUSED', paymentStatus: 'PAY_AT_COUNTER' }, true), 'UNPAID_TICKET');
});

test('escapes CSV formula injection and builds clean CSV', () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  const csv = buildCsvDocument(['ID', 'Name'], [['MC-1', 'Riya, Sharma']]);
  assert.equal(csv, 'ID,Name\nMC-1,"Riya, Sharma"');
});

test('extracts hex QR token cleanly from raw code or URL', () => {
  const tok = 'a'.repeat(48);
  assert.equal(extractQrTokenFromScan(tok), tok);
  assert.equal(extractQrTokenFromScan(`https://example.com/verify?t=${tok}`), tok);
  assert.equal(extractQrTokenFromScan('TKT-2026-ABCD1234'), 'TKT-2026-ABCD1234');
});
