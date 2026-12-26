# Merchant-verified Hyp settlement (no APISign VERIFY)

Use when:

- Hyp merchant portal shows an **approved** transaction,
- The customer **did not** complete the success redirect to Seham,
- Full signed redirect parameters are **unavailable**,
- Staff have **portal evidence** (txn id, amount, date, `Order` = Seham `orderReference`).

This is **not** cryptographic APISign verification. Payments are stored as `verificationStatus: merchant_verified`.

## Staff UI

Academy OS → Registration request → **payment_pending** → disclosure **Merchant-portal settlement**.

Required fields:

- Hyp transaction ID (unique — blocked if already used on another payment)
- Portal approval time (ISO UTC)
- Audit reason (why manual settlement is justified)
- Evidence summary (portal: amount ILS, Order ref, local time)

## Uniqueness and idempotency

- `provider_transaction_reference` is unique at DB level.
- Re-running the same txn + order returns **already complete** without duplicate invoice/notification when settlement was applied once.

## Fulfillment rules

- **studio_service / in-person registration:** registration → `paid`; **no** recorded-course enrollment.
- Invoices and paid confirmation emails run through normal post-settlement hooks once.

## Ops CLI (production)

```bash
cd backend
npx vercel env run --environment production -- cross-env APP_ENV=production SEHAM_DEPLOYMENT_MODE=production VERCEL_ENV= npx tsx scripts/ops/production-merchant-verify-registration-hyp.mts REG-20261226-490C6469DB 537051496 --portal-approved-at 2026-12-26T13:35:35.000Z --admin-id <staff_user_id> --audit-reason "..." --evidence "..."
```

Run **after** migration `20261226_170000_payment_merchant_verified_enum` is applied on production.

## Audit

Event: `payment_merchant_verified_settlement` with masked txn id, terminal, order reference, `verificationMethod: merchant_portal_not_apisign`.