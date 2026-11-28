# Gift & redemption architecture (Phase 11)

## Gift products (`gift-products`)

Maps approved modal program values to catalog slugs. Prices use minor units and `purchasable: false` until payment verification is enabled.

## Vouchers (`gift-vouchers`)

- Redemption secrets: `generateGiftRedemptionCode()` → SHA-256 hash with server pepper; never store plaintext after delivery.
- Status machine: `pending_payment` → `issued` → `redeemed` / `awaiting_scheduling` → `fulfilled`; also `expired`, `revoked`, `cancelled`.
- **Issuance** only after verified payment (not implemented — checkout returns `payment_provider_unavailable` / `gift_checkout_disabled`).

## Redemption

`POST /api/academy/v1/me/gifts/redeem` — session required; PostgreSQL rate limit (`academy_rate_limits`).

**Transactional claim (Phase 11.5):**

1. `SELECT … FOR UPDATE` on `gift_vouchers` by `code_hash`.
2. Conditional `UPDATE … WHERE status = 'issued'` (single winner under concurrency).
3. Digital: `INSERT enrollments` with unique `source_reference` + link `fulfillment_enrollment_id`.
4. Full `ROLLBACK` on any failure (test fault hook verifies voucher stays `issued`).

- `digital_course`: enrollment `source: gift` (SQL insert; Payload hooks skipped intentionally in TX).
- Manual gifts: `awaiting_scheduling` — staff coordination in `/os/gifts/vouchers/[id]`.

## Commerce reuse

Orders `items` may reference `giftProduct`; product types include `gift_product`. No parallel payment engine.

## Refund policy

Client approval required before automatic voucher revocation on refund.