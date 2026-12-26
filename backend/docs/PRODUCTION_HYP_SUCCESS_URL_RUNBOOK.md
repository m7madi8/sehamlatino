# Hyp success URL — launch checklist

## Critical fact

**`HYP_RETURN_URL` is not sent in the APISign SIGN request.** Seham builds hosted checkout with `buildHypSignRequestParams()` (amount, order, coin, client fields only). Hyp redirects the customer after payment using **terminal settings in the Hyp merchant portal**, not the Vercel env var.

If portal Success URL ≠ backend return route, customers can pay at Hyp while **Seham never receives VERIFY** — even when the green Hyp screen appears.

## Required URLs (production)

| Setting | Value |
|--------|--------|
| **Hyp portal Success URL** | `https://www.sehamlatino.co/api/academy/v1/payment/hyp/return` |
| **`HYP_RETURN_URL` (Vercel production)** | Same URL (documentation + ops audits) |
| **`SERVER_URL`** | `https://www.sehamlatino.co` (host should match return URL host) |

## Verification steps (before declaring checkout ready)

1. **Portal:** Log in to Hyp Pay → Settings → Payment page & API → set Success URL to the exact HTTPS path above (no trailing slash mismatch).
2. **Env:** Run `npx vercel env run --environment production -- npx tsx scripts/ops/audit-production-hyp-env-structural.mts` — `returnUrlPathOk` must be true.
3. **End-to-end:** Complete one **low-value real** payment (or staging test terminal `00100…` on staging). Confirm:
   - Browser hits `/api/academy/v1/payment/hyp/return` (Vercel logs: `return_received`, no logged query secrets).
   - Order API shows `paymentSettled: true` and `paymentVerificationStatus: "verified"` (APISign VERIFY).
   - Correct journey return page (registration / checkout / gift) — not assumed from Hyp green screen alone.

## Missed redirect (existing paid txn at Hyp)

Do **not** guess VERIFY parameters. Options:

- **Preferred:** Recover full signed success redirect and call return handler once.
- **Guarded:** Staff **merchant-portal settlement** (`payment_merchant_verified_settlement` audit) — see `MERCHANT_VERIFIED_SETTLEMENT.md`.

No second Hyp charge for the same order.

## Why automatic settlement can still fail (incidents)

| Cause | Signal | Mitigation |
|--------|--------|------------|
| Success URL not pointing at Seham return | Paid at Hyp; DB payment `unverified`; no `hyp_return` audit | Fix portal Success URL; merchant-verify with portal txn match |
| Customer closes browser before redirect | Same as above | Merchant-verify; educate staff on Hyp portal lookup |
| Return hits Seham but VERIFY cannot run (no `Sign` in query) | `CCode=200` from reconstructed VERIFY | APISign path only with full redirect; else merchant-verify |
| Return handler error before fix deploy | Vercel 5xx on return; order stuck `processing` | Replay return if signed params saved; else merchant-verify |
| Wrong post-payment **frontend** redirect | VERIFY succeeded but wrong page | Fix `FRONTEND_URL` / journey routing (`hyp-return-routing.ts`) |

**Staff monitoring:** Academy OS overview shows **Hyp payments need staff review** (stale unverified attempts ≥2h, processing without verify, txn stored but unsettled). Counts **do not** mark orders paid.