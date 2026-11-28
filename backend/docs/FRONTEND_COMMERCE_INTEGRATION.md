# Frontend commerce integration (Phase 07+)

**Backend-only contract.** Approved pages (`seham-studio/checkout.html`, `online-course.html`, `account.html`, `library.html`) are unchanged in Phase 07.

## Flow (future Phase 08+)

1. Unauthenticated user selects a course → redirect to student login/register.
2. Authenticated student requests authoritative pricing from catalog API (never trust displayed HTML prices alone).
3. Student selects **one** currency (ILS / USD / EUR) — no mixed-currency checkout.
4. `POST /api/academy/v1/checkout/sessions` with `Idempotency-Key` header.
5. If `checkoutAvailable: false` / `503 payment_provider_unavailable`, show “payment coming soon” (current production state).
6. When provider is live: redirect to hosted `checkoutUrl` (not implemented in Phase 07).
7. Provider webhook + server verification grant enrollment (Phase 08) — **browser return alone is not proof of payment**.

## Checkout request

```
POST /api/academy/v1/checkout/sessions
Headers:
  Cookie: seham-student-token=…
  Idempotency-Key: <uuid>
  Origin: <FRONTEND_URL>
Body:
  { "courseSlug": "bachata-lady-style", "currency": "ILS" }
```

Do **not** send `totalMinor`, `amountMinor`, or `discount`.

## Student orders

- `GET /api/academy/v1/me/orders`
- `GET /api/academy/v1/me/orders/:reference`

Credentials: `include`. Responses are `Cache-Control: private, no-store`.

## Error codes (selected)

| Code | Meaning |
|------|---------|
| `commerce_not_ready` | Course not commercially enabled |
| `commerce_disabled` | `purchasable` false |
| `payment_currency_disabled` | `acceptedForPayment` false |
| `already_enrolled` | Active entitlement |
| `pending_order_exists` | Duplicate pending checkout |
| `payment_provider_unavailable` | Order may exist; no hosted checkout yet |

## Ownership UX

If student already owns the course, show library access — do not start checkout.

Preserve existing visual identity; wire APIs behind existing CTAs when approved.