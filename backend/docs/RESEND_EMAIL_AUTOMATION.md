# Resend email automation (Phase 2D)

## Overview

Transactional email flows through a durable **Notification Outbox** → **worker** → **Resend** adapter. Business operations only **enqueue** rows; they never call Resend directly.

```
Business event → enqueueNotification() → notification_outbox (queued)
      → runNotificationWorker() → dispatchQueuedEmail() → sendViaResend()
```

Email failure **does not** roll back orders, payments, or private lesson requests.

## Official email addresses

| Address | Role | Mailbox |
|---------|------|---------|
| `seham@sehamlatino.co` | Personal communication, private lessons, **Reply-To** on automated mail | Must be hosted separately (not Resend) |
| `support@sehamlatino.co` | Platform / technical support (footers, privacy, registration forms) | Must be hosted separately (not Resend) |

Resend **sends only**. Domain verification in Resend does **not** create mailboxes. Mailbox setup is a separate step (e.g. Namecheap email hosting) — no DNS changes are made from this repo.

Do **not** use `noreply@` or legacy Gmail as official platform contact.

## Resend setup (manual)

1. Verify `sehamlatino.co` in Resend (for sending).
2. Create `RESEND_API_KEY` with send permission.
3. Configure backend env:

```env
EMAIL_PROVIDER=resend
RESEND_API_KEY=
EMAIL_FROM="Seham Latino <seham@sehamlatino.co>"
EMAIL_REPLY_TO=seham@sehamlatino.co
```

## Environment variables

| Variable | Required | Notes |
|----------|----------|--------|
| `EMAIL_PROVIDER` | For send | `console` / `stub` in dev/test; `resend` in staging/production |
| `RESEND_API_KEY` | When `resend` | Preferred |
| `EMAIL_API_KEY` | Legacy alias | Used if `RESEND_API_KEY` unset |
| `EMAIL_FROM` | Recommended | `Seham Latino <seham@sehamlatino.co>` |
| `EMAIL_REPLY_TO` | Recommended | `seham@sehamlatino.co` — customer replies |
| `NOTIFICATION_WORKER_SECRET` | Worker HTTP | See `NOTIFICATION_WORKER_SETUP.md` |

## Templates

- Shared layout footer includes **`support@sehamlatino.co`** (AR/EN).
- Sender display name: **Seham Latino** (via `EMAIL_FROM`).
- Replies route to **`seham@`** through Resend `reply_to`.

## Event mapping

See Phase 2D report — private lessons, purchase, payment, invoice (when ready).

## Webhooks

Deferred — outbox `sent` = provider acceptance.

## Troubleshooting

| Symptom | Check |
|---------|--------|
| `not_configured` | `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM` |
| Replies bounce | Mailbox for `seham@` hosted outside Resend |
| Support mail unanswered | Mailbox for `support@` hosted outside Resend |

## Tests

```bash
cd backend && npm run test:int -- tests/int/email-automation.int.spec.ts
```

Mock `fetch` only — no live sends.