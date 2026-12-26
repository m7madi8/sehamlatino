# Notification worker setup

## Architecture

- PostgreSQL `notification_outbox` durable queue
- Atomic claim via `FOR UPDATE SKIP LOCKED` + `processing` status
- Each claim stores a `proc:…` token in `provider_reference`; dispatch/finalize runs only while that token matches (prevents a stale worker from marking `sent` after reclaim)
- While Resend I/O runs, `withClaimLeaseRenewal` bumps `updated_at` on the held claim (`NOTIFICATION_LEASE_RENEWAL_MS`, default ~stale/4) so long requests are not reclaimed mid-flight; Resend HTTP is bounded by `RESEND_REQUEST_TIMEOUT_MS` (default 120s)
- Before each batch: `reclaimStaleProcessingRows` (default 15m via `NOTIFICATION_PROCESSING_STALE_MS`) returns stuck rows to `queued` and clears claim tokens; promotes `not_configured` when Resend is configured
- Reconciliation backfills missing private-lesson “received” and commerce purchase outbox rows (no client resubmit)
- **At-least-once delivery:** if Resend accepts a message and the worker crashes before `sent`, reclaim may enqueue a duplicate send. Mitigate with a conservative stale TTL; exactly-once is not guaranteed with the provider alone
- Resend adapter for provider send (`EMAIL_PROVIDER=resend`)
- Bounded retries with exponential backoff (`NOTIFICATION_MAX_ATTEMPTS`)

## Configuration

```
EMAIL_PROVIDER=resend
RESEND_API_KEY=re_...
EMAIL_FROM="Seham Latino <seham@sehamlatino.co>"
EMAIL_REPLY_TO=seham@sehamlatino.co
NOTIFICATION_WORKER_SECRET=<openssl rand -hex 32>
NOTIFICATION_WORKER_BATCH_SIZE=10
NOTIFICATION_MAX_ATTEMPTS=8
```

## Running

### Prompt delivery

New `queued` outbox rows schedule a **post-response worker kick** (`scheduleNotificationWorkerKick` via Next.js `after()`). That drains the batch within seconds of enqueue on Vercel. The **15-minute cron** in `vercel.json` remains a fallback if a kick does not run (non-request context, kick failure, or rows left after a partial batch).

### Process / cron (recommended)

```bash
npm run worker:notifications
```

### HTTP (alternative)

```http
POST /api/internal/workers/notifications
Authorization: Bearer <NOTIFICATION_WORKER_SECRET>
```

## Delivery guarantees

- **At-least-once** enqueue (unique `eventReference`)
- **`sent`** means Resend accepted the message, not confirmed inbox delivery
- Order / enrollment / gift fulfillment **never rolls back** on email failure