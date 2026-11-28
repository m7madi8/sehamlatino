# SEHAM Academy OS — Phase 07 Commerce Engine Report

**Date:** 2026-11-28  
**Verdict — commerce foundation:** **READY (conditional)**  
**Verdict — live payment / checkout:** **NOT READY** (no approved provider; `purchasable` / `acceptedForPayment` / `commercialReady` remain off in production catalog)

---

## 1. Executive summary

Phase 07 adds a **provider-independent** commerce layer: **orders** with immutable line-item snapshots, **payments** and **refunds** foundations, **checkout idempotency**, authoritative pricing, entitlement-aware purchase guards, student order APIs, and a **checkout** endpoint that creates pending orders but returns **`payment_provider_unavailable`** until Phase 08. No payment SDK, no fake checkout URLs, no change to Bachata catalog payment flags.

**Phase 06 checkpoint:** git commit **`e88537a`** (backend only).

---

## 2. Previous phase validation

Phases 02–06 reports reviewed. PostgreSQL, Payload, split cookies, enrollments, entitlement service, Bunny playback (Phase 06), and migrations verified via integration tests.

---

## 3. Outstanding verification resolution

| Check | Result |
|-------|--------|
| Integration tests (auth, enrollments, playback, commerce) | **41/41 PASS** |
| Playwright `dual-session.e2e.spec.ts` | **PARTIAL** — Chromium installed; re-run after `pnpm dev` on port 3000 |
| Manual `/admin` enrollment UI | Partially covered by existing admin E2E + enrollment integration tests |
| Live Bunny playback | Still **BLOCKED** (unchanged) |

---

## 4. Commerce architecture

- **Orders** (`orders`) — embedded immutable `items[]`, pricing/customer JSON snapshots  
- **Payments** (`payments`) — multiple attempts per order; verification status separate from record status  
- **Refunds** (`refunds`) — lifecycle fields; no provider refund implementation  
- **Checkout idempotency** (`checkout-idempotency`) — scoped to student + key  
- **Services:** `pricing-authority`, `purchase-eligibility`, `checkout`, `payment-provider`, `fulfillment-contract`, `financial-reporting`

---

## 5. Authoritative pricing

Catalog `courses.pricing[]` is the single source of truth. Integer **minor units** only. Checkout rejects client `amountMinor` / `totalMinor`. No FX conversion. Bachata seed remains **ILS 33500**, **USD 11000**, **EUR 9500**, all `acceptedForPayment: false`.

---

## 6–9. Orders, snapshots, state machine

Separate **order**, **payment**, and **fulfillment** status fields. Financial snapshots immutable via hooks. Public references: `SEA-YYYYMMDD-…`. Pending TTL default **7 days** (`DEFAULT_PENDING_ORDER_TTL_SECONDS`).

---

## 10–11. Checkout & idempotency

`POST /api/academy/v1/checkout/sessions` requires `Idempotency-Key`, validates student + course + currency, blocks duplicate enrollment/pending orders, creates pending order, then **503** `payment_provider_unavailable` when no `PAYMENT_PROVIDER` + `PAYMENT_API_KEY`.

---

## 12–16. Payments, provider, fulfillment, refunds, admin

Payload admin **COMMERCE** group. Collections are not student-writable; financial fields are hook-protected from casual admin edits. `fulfillPaidOrder()` explicitly **503** until Phase 08.

---

## 17–18. Reporting

` summarizeVerifiedRevenueByCurrency()` counts only **`paymentStatus=paid`** + **`orderStatus=confirmed`**. Manual enrollments excluded. Per-currency totals only.

---

## 19. API contracts

| Method | Route |
|--------|--------|
| GET | `/api/academy/v1/me/orders` |
| GET | `/api/academy/v1/me/orders/:reference` |
| POST | `/api/academy/v1/checkout/sessions` |

Docs: `backend/docs/FRONTEND_COMMERCE_INTEGRATION.md`, `backend/docs/PAYMENT_PROVIDER_CONTRACT.md`.

---

## 20–21. Security

Students: read own orders only. Order/payment/refund **create** denied at collection access (server `overrideAccess` only). Students cannot mark orders paid. GraphQL mutations disabled on commerce collections.

---

## 22. Automated tests

```
npm run test:int   → 41/41 PASS (includes commerce.int.spec.ts)
npm run typecheck  → PASS
npm run lint       → PASS (warnings only)
npm run build      → PASS
```

---

## 23. Runtime verification

Production build registers checkout and order routes. Use a free port (e.g. **3004**) when 3000/3002/3003 are occupied.

---

## 24. Browser verification

`tests/e2e/dual-session.e2e.spec.ts` added for admin+student cookie coexistence and logout isolation. Execute:

`npm run test:e2e -- tests/e2e/dual-session.e2e.spec.ts` with backend on `SERVER_URL` (Playwright `reuseExistingServer`).

---

## 25. Modified files (summary)

Commerce collections, migrations `20261128_171159_phase07_commerce`, checkout/orders APIs, services, hooks, tests, docs, `.env.example` payment placeholders.

**Unchanged:** `seham-studio/*` (local unstaged edits excluded).

---

## 26. Remaining blockers

1. Client payment provider selection and credentials  
2. Deliberate enablement of `acceptedForPayment` / `purchasable` / `commercialReady`  
3. Phase 08 verification + fulfillment  
4. Tax/invoice policy (client + accountant)  
5. Live Bunny (optional)

---

## 27. Required business decisions

VAT/tax treatment, invoice requirements, renewal policy for active enrollments, pending-order timeout in production, refund ↔ access revocation policy.

---

## 28. Phase 08 readiness verdict

**GO (conditional)** — order model, snapshots, idempotency, and provider boundary are ready for a single verified gateway integration without rewriting enrollments or catalog pricing.