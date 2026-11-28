# Payment provider contract (Phase 08 preparation)

No gateway is integrated in Phase 07. Server env placeholders:

- `PAYMENT_PROVIDER`
- `PAYMENT_API_KEY`
- `PAYMENT_WEBHOOK_SECRET`

## Required provider capabilities (client decision)

| Capability | Required for Seham Academy OS |
|------------|-------------------------------|
| Hosted checkout (no raw card on academy server) | **Yes** |
| ILS, USD, EUR (merchant accounts) | **Evaluate per provider** — do not assume all three on one account |
| Server-side payment verification | **Yes** |
| Signed webhooks with idempotent processing | **Yes** |
| Refunds API (or manual reconciliation) | Desirable |
| Test + production credentials | **Yes** |

## Integration boundary

```text
checkout.ts          → creates pending order + snapshots
PaymentProviderAdapter → createHostedCheckoutSession()
verification service (Phase 08) → marks payment verified, confirms order
fulfillment-contract   → creates enrollment from order item snapshot
```

## Security rules

- Never accept client-declared `paid` status.
- Never store PAN, CVV, or magnetic data.
- Webhook secrets server-only.
- Match provider amount/currency to order `totalMinor` + `currency` before fulfillment.

## Activation checklist (future)

1. Client selects and contracts with provider.
2. Enable `acceptedForPayment` per currency in Payload (deliberate, per currency).
3. Set `commercialReady` + `purchasable` only when legal/tax decisions are complete.
4. Configure env vars on server; register webhook URL.
5. Verify test transaction end-to-end before production.

Provider pricing/fees are **not** documented here — obtain from the chosen vendor.