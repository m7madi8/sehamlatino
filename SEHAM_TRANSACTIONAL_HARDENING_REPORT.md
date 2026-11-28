# SEHAM Transactional Hardening — Phase 11.5 Report

**Date:** 2026-11-28  
**Base:** Phase 10 checkpoint `62b8f91`  
**Scope:** Atomic gift redemption, PostgreSQL rate limits, gift audit lifecycle, Academy OS fulfillment/revocation, notification review — **no live payments, no push/deploy**

---

## 1. Executive summary

Phase 11.5 closes pre-payment transactional gaps: concurrent redemption is serialized with `FOR UPDATE` + conditional status updates inside a single PostgreSQL transaction; enrollments use unique `source_reference`; student-scoped rate limiting persists in `academy_rate_limits`; gift events write to immutable `security-audit-logs`; Academy OS supports product edit, voucher inspection, manual coordination, revocation, and notification retry. Commercial flags remain disabled pending client approval.

## 2. Phase 11 checkpoint

Git commit created locally (not pushed) grouping verified Phase 11/11.5 backend and gift-wiring studio assets. Unrelated studio marketing/CSS edits and env files **excluded**.

## 3. Security findings (targeted red team)

| Area | Finding | Action |
|------|---------|--------|
| Gift redemption | Race could double-enroll | **Fixed** — PG transaction + row lock |
| Gift redeem | Brute-force codes | **Mitigated** — PG rate limit per student (20 / 10 min) |
| Gift codes | Scan-all-vouchers pattern | **Removed** — hash-index lookup + lock |
| Voucher REST | Student PATCH | **Blocked** — staff access; E2E confirms 403 |
| Email outbox | Console stub marked sent | **Documented** — only when provider env set; else `not_configured` |
| Refund→revoke | Auto-revoke | **Still disabled** — staff reason required |

## 4. Concurrent redemption architecture

`redeemGiftVoucher` → `withPgTransaction`:

1. `SELECT … FOR UPDATE` on `gift_vouchers` by `code_hash`.
2. `UPDATE … WHERE status = 'issued'` → at most one claimant.
3. Digital: `INSERT enrollments` + `ON CONFLICT (source_reference) DO NOTHING`.
4. Link `fulfillment_enrollment_id`.
5. Audit **after** successful commit.

## 5. Concurrent request test evidence

`tests/int/gift-redemption-concurrency.int.spec.ts` — **8/8 PASS**

- Parallel redeem: **2, 5, 10** (same student + different students).
- Exactly **one** HTTP 200; remainder **409**.
- Exactly **one** gift enrollment per voucher.
- Terminal voucher status **redeemed**.

## 6. Transaction rollback verification

Test-only `testFailAfterClaim` ( `APP_ENV=test` ): throws after voucher claim, full **ROLLBACK** — voucher remains `issued`, zero enrollments.

## 7. Rate limiting architecture

- Table: `academy_rate_limits` (migration `20261129_120000_phase115_transactional_hardening`).
- API: `checkPgRateLimit` / `studentActionRateLimitKey`.
- Redeem route: **429** + `Retry-After`.
- Auth routes retain in-memory limiter (documented single-node); redeem uses **PostgreSQL** for multi-instance safety.

## 8. Gift code security

- 10-byte CSPRNG body → `SEHAM-XXXXX-XXXXX` (~33 bits alphabet).
- SHA-256 with optional `GIFT_CODE_PEPPER` (rotation doc in `gift-code.ts` — existing vouchers keep stored hash).
- Public/admin: suffix only; no plaintext in logs/APIs.

## 9. Gift lifecycle audit

Extended `recordSecurityAudit` events: product create/update, voucher issue/redeem/revoke, manual fulfillment start/complete, notification retry. Collection hooks on `gift-products` / `gift-vouchers`. Redemption writes `gift_voucher_redeemed` with previous/new status metadata (no codes).

## 10. Manual fulfillment

`/os/gifts/vouchers/[id]` — coordination status, schedule, notes, confirm fulfillment (manual modes only; **no** online enrollment). Server actions: `updateVoucherCoordination`, `confirmManualGiftFulfillment`.

## 11. Voucher revocation

`revokeGiftVoucher` — staff-only, reason required, states `issued` / `awaiting_scheduling` only; no automatic course access revocation for redeemed digital gifts.

## 12. Notification reliability

- Idempotent `eventReference` on outbox create.
- States: `queued`, `sent`, `failed`, `not_configured`.
- Delivery failure does not roll back redemption/commerce.
- OS communications table on `/os/gifts`; `retryNotification` re-dispatches when configured.

## 13. Payment fulfillment preparation

Boundary unchanged: verified payment → voucher `issued`; verified course purchase → enrollment; refund reconciliation **not** automated. Gift checkout remains fail-closed.

## 14. Academy OS verification

E2E: gifts overview, products edit link, manual voucher detail, unauthorized REST patch. Screenshots: `gifts-overview.png`, `gifts-products.png`, `voucher-manual.png`.

## 15. Database migrations

`20261129_120000_phase115_transactional_hardening` — rate limits, coordination fields, fulfillment enrollment FK, audit enum values. Fresh chain **PASS** (8 migrations).

## 16. Automated test results

| Gate | Result |
|------|--------|
| typecheck | **PASS** |
| lint | **0 errors** |
| test:int | **66/66** |
| test:migrations:fresh | **PASS** |
| build | **PASS** |
| test:e2e | **25/25** |
| test:e2e:fullstack | **62/62** |

## 17. Browser screenshots

`backend/test-results/screenshots/gifts-os/*`, `backend/test-results/fullstack/gifts/*`

## 18. Modified files (highlights)

`gift-redemption.ts`, `pg-pool.ts`, `rate-limit-pg.ts`, `gift-audit.ts`, `academy-os/actions/gifts.ts`, OS voucher/product pages, migration `20261129_*`, concurrency + E2E specs.

## 19. Required client decisions

Unchanged from Phase 11: expiration, purchasable flags, refund→revoke, payment provider, email provider, completion threshold.

## 20. Remaining external blockers

Verified payment webhooks, transactional email provider, production pepper rotation runbook, Bunny signing in production.

## 21. Payment integration readiness verdict

**Architecturally CONDITIONAL** — boundaries are defined and tested; **BLOCKED** on external verification before live money.

---

## Final verdict matrix

| Domain | Status |
|--------|--------|
| AUTHENTICATION | **CONDITIONAL** — solid; production OAuth/email TBD |
| ENTITLEMENTS | **READY** (tested) |
| VIDEO SECURITY BACKEND | **CONDITIONAL** — Bunny signing env-dependent |
| LEARNING PROGRESS | **READY** |
| COMMERCE ENGINE | **CONDITIONAL** — no live provider |
| GIFT REDEMPTION | **CONDITIONAL** — transactional core hardened; issuance still payment-gated |
| TRANSACTIONAL INTEGRITY | **CONDITIONAL** — PG redemption ready; payment fulfillment pending |
| ADMINISTRATIVE OPERATIONS | **CONDITIONAL** — OS gift ops complete for defined workflows |
| NOTIFICATION INFRASTRUCTURE | **NOT READY** — outbox yes; provider unverified |
| EXTERNAL SERVICES | **BLOCKED** |
| PAYMENT INTEGRATION | **BLOCKED** |

**Platform:** **NOT READY** for live financial transactions until payment + email providers are verified and client commercial policies are approved.