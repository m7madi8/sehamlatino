# Hyp merchant portal bulk reconcile (open Seham orders)

## Official API scope

Hyp Pay documented actions (`developers.hyp.co.il/pay/reference/actions`) do **not** include:

- Bulk transaction export
- Lookup by merchant `Order` reference without the success redirect query (APISign VERIFY)

`getToken` and txn-id probes are **not** proof of order binding (no reliable `Order` / `Fild1` in responses for reconciliation).

## Required evidence

1. **Merchant portal export** (CSV/Excel) for the terminal date range covering pending orders, with at least:
   - Transaction `Id`
   - Merchant order reference (`Order` / `Fild1` = Seham `SEA-…`)
   - Amount + currency (`Coin`)
   - Approval status / `CCode`
2. Or **full signed success redirect** query (for APISign VERIFY replay only).

## Seham tooling

| Script | Purpose |
|--------|---------|
| `production-hyp-open-orders-audit.mts` | Read-only category counts |
| `production-hyp-pending-detail-readonly.mts` | Deep row: invoices, outbox, audits |
| `production-match-hyp-portal-export.mts` | Match portal CSV → open orders (no writes) |
| `production-merchant-verify-registration-hyp.mts` | Guarded settle when portal txn matches |
| `production-reconcile-hyp-txn.mts` | APISign VERIFY replay when txn id + amount known (no `Sign` → not sufficient alone) |

## Classification rules

- **paid_and_matched** — Portal row matches `order_reference`, amount, currency, approved; Seham not paid → merchant_verified or VERIFY replay.
- **unpaid** — Portal shows no row for `Order` after complete export window, or explicit decline/cancel.
- **unresolved** — No export, ambiguous amount, duplicate txn ids, or multiple rows per order.
- Absence of txn id **in Seham** is not proof of nonpayment.

## Browser closed before redirect

Hyp Pay has **no documented server callback** for hosted checkout. If the buyer closes the browser before the Success URL redirect, Seham will not receive VERIFY. Use Academy OS **Hyp payments need staff review** (stale attempts) + portal match + merchant_verified — never auto-mark paid from age or amount alone.