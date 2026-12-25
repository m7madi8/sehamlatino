# Unified registration system

## Flow

1. Visitor submits `POST /api/academy/v1/registration-requests` (site modal or page forms).
2. Staff review in **Academy OS → طلبات التسجيل** (`/os/registration-requests`).
3. On approve: existing commerce creates `orders` + Hyp hosted checkout; request → `payment_pending`.
4. On approve: enqueue **one** `registration_payment_link` email (`eventReference` …`:approval`). Manual resend uses `…:resend:{token}` with a **reminder** subject. Hyp reissue does **not** auto-send email.
5. Hyp VERIFY + settlement → `invoice_email` with PDF (registration orders use payment-confirmed copy).

Email policy: `registration_request_received` on submit (once); `registration_payment_link` on approve (once); after verified payment → `invoice_email` + PDF only.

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