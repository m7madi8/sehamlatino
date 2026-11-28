# Production environment (Phase 12B)

## Environment tiers

| `APP_ENV` | Purpose | Cookie `Secure` | Origin policy | Media default |
|-----------|---------|-----------------|---------------|---------------|
| `development` | Local engineering | off | relaxed without `Origin` | `local` |
| `test` | CI / Vitest / Playwright | off | relaxed without `Origin` | `local` |
| `staging` | Pre-production mirror | on | strict allowlist | `s3` required |
| `production` | Live academy | on | strict allowlist | `s3` required |

Validated in `backend/src/lib/env.ts`. Staging and production invoke `assertProductionSafeEnv()` (`backend/src/lib/production-validation.ts`).

## Required variables (all environments)

- `APP_ENV`, `DATABASE_URL`, `PAYLOAD_SECRET`, `SERVER_URL`, `FRONTEND_URL`

## Staging / production mandatory

- `GIFT_CODE_PEPPER` (min 16 chars)
- `MEDIA_STORAGE_MODE=s3` with `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
- `EMAIL_PROVIDER=resend` with `EMAIL_API_KEY` and `EMAIL_FROM`
- Non-development `DATABASE_URL` (dev Docker markers rejected)

## Trusted browser origins

Set `TRUSTED_ORIGINS` as a comma-separated list. `SERVER_URL` and `FRONTEND_URL` are always included.

Production topology example:

```
SERVER_URL=https://admin.sehamlatino.com
FRONTEND_URL=https://sehamlatino.com
TRUSTED_ORIGINS=https://www.sehamlatino.com
```

Payload `cors` / `csrf` and academy API routes use `getAllowedOrigins()`.

## Optional integrations

| Variable | When needed |
|----------|-------------|
| `GOOGLE_CLIENT_*` | Google OAuth |
| `BUNNY_*` | Stream management + signed playback |
| `PAYMENT_*` | Future gateway phase (still disabled at checkout) |
| `NOTIFICATION_WORKER_SECRET` | Cron / HTTP worker authentication |
| `COOKIE_DOMAIN` | Only if deliberately sharing cookies across subdomains |

## Never commit

Real credentials, Resend keys, R2 keys, production `PAYLOAD_SECRET`, or `GIFT_CODE_PEPPER`.

Copy from `backend/.env.example` only.