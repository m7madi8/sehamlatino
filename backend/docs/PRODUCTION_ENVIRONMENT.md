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

- `APP_ENV`, `DATABASE_URI` or `DATABASE_URL`, `PAYLOAD_SECRET`, `SERVER_URL`, `FRONTEND_URL`

`DATABASE_URI` is the Vercel/Neon name. `DATABASE_URL` remains the local name. If both are set they must be the same host and database, and `DATABASE_URI` is used. The application connection should be Neon's pooled host (`-pooler`) with `sslmode=require`. Migrations and backups use `DATABASE_URL_UNPOOLED` when set, otherwise the direct host derived by removing `-pooler`.

On Vercel, leave `DATABASE_POOL_MAX` unset (one connection per serverless instance, maximum 3). Preview deployments must use a separate Neon branch and `ALLOW_PREVIEW_DATABASE=true`. `APP_ENV=production` is refused on Vercel Preview.

## Staging / production mandatory

- `GIFT_CODE_PEPPER` (min 16 chars)
- `MEDIA_STORAGE_MODE=s3` with `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
- `EMAIL_PROVIDER=resend` with `EMAIL_API_KEY` and `EMAIL_FROM`
- Non-development `DATABASE_URL` (dev Docker markers rejected)

## Trusted browser origins

Set `TRUSTED_ORIGINS` as a comma-separated list. `SERVER_URL` and `FRONTEND_URL` are always included.

Production topology example (student Google OAuth via Vercel same-origin `/api` proxy):

```
SERVER_URL=https://sehamlatino.com
FRONTEND_URL=https://sehamlatino.com
TRUSTED_ORIGINS=https://www.sehamlatino.com,https://admin.sehamlatino.com
```

`SERVER_URL` is the Google OAuth redirect base (`{SERVER_URL}/api/academy/v1/auth/google/callback`).
For the public-site proxy topology it must be the browser-facing origin (`https://sehamlatino.com`), not only the admin host.
Admin OS may still be served from `https://admin.sehamlatino.com` separately.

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