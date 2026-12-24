# Unified registration system

## Flow

1. Visitor submits `POST /api/academy/v1/registration-requests` (site modal or page forms).
2. Staff review in **Academy OS → طلبات التسجيل** (`/os/registration-requests`).
3. On approve: existing commerce creates `orders` + Hyp hosted checkout; request → `payment_pending`.
4. WhatsApp template sends payment URL — **no** registration emails on submit, approve, reject, or payment link.
5. Hyp VERIFY + settlement → `invoice_email` only (PDF required; worker retries outbox if PDF generation fails).

Email policy: no mail on accept/reject/submit; no payment-link mail; after verified payment → payment confirmation email with PDF invoice.

**Gifts** stay on direct `POST /gifts/checkout` (no approval step).

## Environment

| Variable | Purpose |
| -------- | ------- |
| `ALLOW_LEGACY_DIRECT_CHECKOUT` | Set `true` only during migration; default blocks public `POST /checkout/sessions` for bare course checkout. |
| `WHATSAPP_PAYMENT_TEMPLATE_NAME` | Meta template for payment link (fallback: gift template name). |
| `WHATSAPP_PAYMENT_TEMPLATE_LANGUAGE` | Template locale (default `ar`). |

## Catalog

- **Online courses**: `purchasable`, `audienceEligibility`, `registrationPricingMode` in OS course editor.
- **Private lessons**: unified API with `serviceKind: private_lesson_offering`.
- **In-person / self-development**: `service-offerings` collection; slugs wired on `register.html`, `self-training.html`, etc.

## Ops

- Local seed: `npm run seed:registration-catalog` (see `docs/REGISTRATION_CATALOG_SLUGS.md`).
- Approve Meta templates (`docs/META_WHATSAPP_REGISTRATION_TEMPLATES.md`) before production WhatsApp sends.

## Tests

`npm run test:int -- registration-requests.int.spec.ts`