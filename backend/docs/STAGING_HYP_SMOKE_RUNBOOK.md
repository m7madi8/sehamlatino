# Staging Hyp Checkout — Smoke Test Runbook (Phase 2A.5)

**Scope:** Verify Hyp **test** checkout end-to-end on Staging. **No real cards.** **No Enrollment** in this phase.

## Preconditions (you / DevOps)

1. Run locally (no secrets in output): `npm run ops:verify-hyp-staging-env` against Staging `.env`.
2. Hyp merchant portal: Success URL = `HYP_RETURN_URL` (must end with `/api/academy/v1/payment/hyp/return`).
3. `PAYMENT_PROVIDER=hyp`, `HYP_PAYMENTS_ENABLED=true`, test terminal (`00100…`), `HYP_ENVIRONMENT=test`.
4. `TRUSTED_ORIGINS` includes every browser origin students use (e.g. `https://www.sehamlatino.com`).
5. Same-origin: static site proxies `/api/*` to backend (Vercel rewrites) **or** `FRONTEND_URL` equals student-facing origin with CORS configured.
6. Course `bachata-lady-style` (or target slug) **commercially ready** in Staging DB.

## Happy path — Arabic

| Step | Action | Expected |
|------|--------|----------|
| 1 | Open `/checkout.html`, sign in | Auth gate clears; checkout form visible |
| 2 | Choose currency (ILS/USD/EUR) | Price updates from API only |
| 3 | Click continue checkout | Status shows preparing/redirect copy → **full browser navigation** (not iframe) to `https://pay.hyp.co.il/p/...` |
| 4 | Complete Hyp **test** payment | Hyp shows success |
| 5 | Browser lands on `/checkout.html?order=…&payment=…` | Query cleaned after load |
| 6 | UI message | **Confirmed** copy only if backend settled (see step 7) |
| 7 | API check (logged-in): `GET /api/academy/v1/me/orders/{order}` | `paymentSettled: true`, `paymentVerificationStatus: "verified"`, `paymentStatus: "paid"` |
| 8 | Reload checkout page | Same status; still **no** library access / enrollment |
| 9 | Repeat on `/en/checkout.html` | Return lands on **English** checkout (`/en/checkout.html`) |

## API verification (no enrollment)

```http
GET /api/academy/v1/me/orders/{orderReference}
Cookie: seham-student-token=…
```

**Pass:** `paymentSettled === true` only with `paid` + `verified`.

**Fail UX:** If URL has `payment=success` but API has `paymentSettled: false` → UI must show **pending verification**, not confirmed.

## Failure & edge scenarios (manual)

| Scenario | How to trigger | Expected |
|----------|----------------|----------|
| Checkout unavailable | Hyp disabled or SIGN fails | Clear error; button re-enabled; no navigation to Hyp |
| Untrusted checkout URL | (should not occur from API) | Frontend blocks assign; shows blocked message |
| Declined card | Hyp test decline | Return `payment=failed`; order not settled |
| User cancel / back | Abandon Hyp page | Order stays unpaid; new attempt = new session if prior failed |
| Forged URL | Visit `?payment=success&order=FAKE` | No confirmed message; API 404 or pending |
| Expired checkout | Pay after `expiresAt` | Backend may set `ORDER_EXPIRED_PAYMENT_RECEIVED`; UI **pending**; ops review (see COMMERCE_OPERATIONAL_STATES.md) |
| Duplicate return | Refresh Hyp return URL | Idempotent; no double charge; `ALREADY_PAID` safe |
| Cross-account | Student B opens Student A `order` in API | `404` |
| Mobile | Repeat happy path on phone browser | Same as desktop |

## What **not** to expect (Phase 2A)

- Course appears in **My Library** automatically.
- Enrollment rows created.
- Refunds executed from this runbook.

## Sign-off checklist

- [ ] `ops:verify-hyp-staging-env` passes with Hyp enabled on Staging
- [ ] One full AR + one full EN smoke on Hyp test terminal
- [ ] API `paymentSettled` matches UI confirmation
- [ ] Operational states doc reviewed with support/admin

## Local Playwright (forged query — not Hyp live)

Requires Docker Postgres on `127.0.0.1:55432`:

```bash
cd backend
docker compose up -d postgres
npm run e2e:prepare
npm run e2e:preflight
npm run test:e2e:fullstack:hyp-return
```