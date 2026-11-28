# Notification worker setup

## Architecture

- PostgreSQL `notification_outbox` durable queue
- Atomic claim via `FOR UPDATE SKIP LOCKED` + `processing` status
- Resend adapter for provider send (`EMAIL_PROVIDER=resend`)
- Bounded retries with exponential backoff (`NOTIFICATION_MAX_ATTEMPTS`)

## Delivery guarantees

- **At-least-once** enqueue (unique `eventReference`)
- **Not exactly-once email** — provider may accept then fail delivery; status `sent` means provider acceptance
- Order / enrollment / gift fulfillment **never rolls back** on email failure

## Configuration

```
EMAIL_PROVIDER=resend
EMAIL_API_KEY=re_...
EMAIL_FROM=Academy <notifications@mail.sehamlatino.com>
NOTIFICATION_WORKER_SECRET=<openssl rand -hex 32>
NOTIFICATION_WORKER_BATCH_SIZE=10
NOTIFICATION_MAX_ATTEMPTS=8
```

## Running

### Process / cron (recommended)

```bash
npm run worker:notifications
```

Railway/Render cron: same command every 2 minutes.

### HTTP (alternative)

```http
POST /api/internal/workers/notifications
Authorization: Bearer <NOTIFICATION_WORKER_SECRET>
```

## Failure handling

| Scenario | Behavior |
|----------|----------|
| Provider 5xx / network | Re-queue with `nextAttemptAt` |
| Provider 4xx rejection | Backoff then `failed` |
| Worker crash mid-batch | Row stays `processing` until retry path (manual requeue if stuck) |
| Duplicate events | Ignored at enqueue via `eventReference` unique index |

Monitor `status=failed` in Academy OS notification collection.