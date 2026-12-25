# Mini Cinema Security Specification

## Data Invariants
1. Inventory counters (`premiumBedsBooked`, `normalChairsBooked`) can never go below `0` or exceed their corresponding total capacities (`premiumBedsTotal`, `normalChairsTotal`).
2. A ticket's `status` transitions strictly forward: `UNUSED -> USED` (only by verified staff/admin during scan) or `UNUSED -> CANCELLED` (only by verified admin). Terminal states (`USED`, `CANCELLED`, `EXPIRED`) cannot be reverted.
3. Public guests cannot `list` bookings, tickets, customers, qr_tokens, ticket_passes, scan_history, or sync_queue.
4. Customer mobile numbers are stored only in `customers`, `bookings`, and `tickets` (readable only by authorized staff/admins), never in `ticket_passes`, `qr_tokens`, or QR payloads.
5. Google Sheets sync events never contain secret `qrToken` values.
6. Booking `totalAmount` must match `(premiumBedQty * inventory.premiumBedPrice) + (normalChairQty * inventory.normalChairPrice)`.
7. `scan_history` entries are immutable audit records created only by verified staff/admins with `scannedAt == request.time`.

## Dirty Dozen Rejection Scenarios
1. Unauthenticated guest attempts `list` on `/bookings` -> DENIED.
2. Unauthenticated guest attempts `list` on `/tickets` -> DENIED.
3. Unauthenticated guest attempts `update` on `/tickets/{id}` to set `status: "USED"` -> DENIED.
4. Unauthenticated guest attempts `update` on `/inventory/current` to decrease `premiumBedsBooked` -> DENIED.
5. Guest attempts `update` on `/inventory/current` exceeding `premiumBedsTotal` -> DENIED.
6. Guest attempts `create` on `/bookings/{id}` with tampered `totalAmount: 1` -> DENIED.
7. Guest attempts `create` on `/tickets/{id}` with initial `status: "USED"` -> DENIED.
8. Staff attempts `update` on `/tickets/{id}` reverting `USED -> UNUSED` -> DENIED.
9. Attacker with unverified email matching admin email attempts admin read/write -> DENIED (`email_verified == true` required).
10. Attacker attempts `create` on `/tickets/{id}` with shadow field `isVerified: true` -> DENIED (`hasOnly` check).
11. Attacker attempts `create` on `/customers/{id}` with 100KB name string -> DENIED (`.size() <= 80`).
12. Attacker attempts `delete` on `/scan_history/{id}` -> DENIED (immutable audit log).
