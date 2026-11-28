# SEHAM Production Infrastructure & Launch Preparation Audit (Phase 12A)

**Date:** 2026-11-28  
**Checkpoint reviewed:** `c4dc31e` (Phase 11 gift commerce + Phase 11.5 transactional hardening)  
**Mode:** Read-only — no deploy, no purchases, no account creation, no code changes  
**Quality gates at checkpoint:** 66/66 int · 25/25 E2E · 62/62 full-stack · typecheck · lint 0 errors · build · migrations fresh

---

## 1. Executive summary

The Seham Latino platform is **functionally mature in development and automated testing** but **not production-ready for commercial transactions**. Application logic, PostgreSQL schema, Academy OS, gift redemption hardening, and static-site integration are verified locally and in CI-like E2E. Production launch still requires: **managed PostgreSQL with backups**, **always-on Node/Next backend hosting**, **durable Payload media storage**, **Vercel (or equivalent) static frontend with API same-origin proxy**, **Bunny Stream live verification**, **Google OAuth production consent**, **transactional email provider + dispatch worker**, **payment provider selection and adapter implementation**, and **environment/secret governance owned by Seham**.

**Recommended architecture (commercial minimum):** Vercel static site on `sehamlatino.com` with rewrites to a **dedicated always-on backend** (Railway Pro or Render Standard web + managed Postgres), single **primary PostgreSQL** (Render Postgres `1c-2g` or Railway small always-on DB), **S3-compatible object storage** for Payload `media` uploads, Bunny for lesson video. **Do not** rely on free-tier database sleep or ephemeral disks for production.

**Launch-readiness verdict:** **NOT READY** — external services unverified; payment live path intentionally disabled; notification delivery not automated in production.

---

## 2. Actual runtime requirements

### Components (from repository)

| Layer | Technology | Role |
|-------|------------|------|
| Public marketing + academy UI | Static HTML/CSS/JS (`seham-studio/`) | Bilingual site, gift modal, account/library/lesson/checkout pages |
| API + CMS + Academy OS | Next.js 16 + Payload 3.94 (`backend/`) | `/api/academy/v1/*`, `/admin`, `/os/*`, GraphQL (Payload default) |
| Database | PostgreSQL 16 (`@payloadcms/db-postgres`) | All catalog, students, commerce, gifts, progress, audit |
| Lesson video | Bunny Stream embed + signed tokens | Not stored on app server |
| Course/marketing images | Payload `media` collection | Local upload default (see §7) |
| Dev DB | Docker Compose `postgres:16-alpine` | Local only |

### Measured (from codebase / scripts)

| Item | Value | Source |
|------|-------|--------|
| Node.js engine | `^22.23.5 \|\| ^24.22.3 \|\| >=26.13.1` | `backend/package.json` |
| Build heap | `--max-old-space-size=8000` (8 GB) | `npm run build` |
| E2E backend port | 3199 default | `E2E_PORT` |
| Full-stack proxy port | 3200 default | `FULLSTACK_PORT` |
| PG pool (gift/rate-limit) | `max: 12` connections | `lib/pg-pool.ts` |
| Payload PG pool | Default adapter pool | `payload.config.ts` |
| Playwright E2E | Fresh DB + `migrate:fresh` + build | `global-setup.ts` |

### Estimated production (starter, not load-tested)

| Resource | Starter estimate | Notes |
|----------|------------------|--------|
| Backend CPU | ≥ 1 vCPU sustained | Payload admin + API; avoid spin-down |
| Backend RAM | ≥ 2 GB runtime | Build needs more; use CI/build with 4–8 GB |
| PostgreSQL | ≥ 1 GB RAM, 10–20 GB disk | Migrations + media metadata + audit growth |
| DB connections | Plan for **25–50** | App pool + `pg-pool` (12) + admin bursts |
| Static bandwidth | Low–moderate | Mostly HTML/CSS/images; video offloaded to Bunny |
| Background tasks | **Required for email** | No automatic outbox processor in repo (§9) |

Video egress and storage are **Bunny-metered**, not app-server bandwidth.

---

## 3. Hosting architecture comparison

Assumptions: commercial use, always-on API, HTTPS, client-owned accounts. Pricing references **official provider docs**; confirm at launch — **source date: 2026-11-28**.

| Criterion | A: Vercel + Railway + PG | B: Vercel + Render + PG | C: Vercel + VPS + PG | D: Single Next host |
|-----------|--------------------------|-------------------------|----------------------|---------------------|
| Static frontend | Vercel (fits `vercel.json`) | Vercel | Vercel or nginx on VPS | Same as backend |
| Backend | Railway web service | Render web service | VPS Docker/PM2 | One Node process |
| PostgreSQL | Railway volume service | Render managed Postgres | VPS or managed PG | Colocated or managed |
| **Est. monthly (starter)** | Hobby $5 + ~$6–15 usage + DB ~$6–20 | Vercel + $25 web + $19–40 DB | VPS ~€5–15 + managed DB | $25–85+ single VM |
| Maintenance | Low | Low | Medium–high | Medium |
| Cold starts | None if always-on | None on paid web | None | None |
| Media persistence | **Needs volume or S3** | **Persistent disk $0.25/GB** | Full disk control | Disk or S3 |
| Payload/Next fit | Excellent | Excellent | Good | Good |
| Client ownership | 4 vendors | 4 vendors | 3–4 vendors | 2–3 vendors |

**Commercial suitability warnings:**
- **Vercel Hobby:** OK for static; review [Vercel commercial terms](https://vercel.com/legal/terms) for academy commerce traffic.
- **Railway Free:** sleep/limits — **not** for production DB/API.
- **Render Free web/Postgres:** spin-down and 30-day free DB expiry — **not** for production.

**Option D:** Deploy only the Next backend and serve static from `public/` or reverse-proxy — possible but couples marketing deploys to backend; current repo keeps `seham-studio/` separate with `vercel.json` rewrites — **Option A or B aligns with existing layout**.

---

## 4. PostgreSQL hosting comparison

| Provider | Starter commercial fit | Connections | Sleep risk | Backups/PITR | SSL | Pooling |
|----------|------------------------|-------------|------------|--------------|-----|---------|
| **Render Postgres** | `1c-2g` ~$40/mo + $0.30/GB storage ([pricing](https://render.com/pricing)) | 100 on small plans | No on paid | PITR on paid | Yes | Built-in pooler docs |
| **Railway Postgres** | ~$6–35/mo resource-based ([pricing](https://docs.railway.com/pricing)) | Depends on RAM | No if always-on | Add-ons (PITR/HA docs) | Yes | PgBouncer optional |
| **Neon** | Serverless branches; verify **no autosuspend** on prod branch | Tiered | Possible on free | Branch/time travel | Yes | Pooler |
| **Supabase** | Postgres + extras; OK if only PG used | Tier limits | Free tier pauses | Pro backups | Yes | Supavisor |
| **VPS self-host** | Full control; ops burden | You configure | You configure | You configure | You configure | You configure |

**Primary recommendation:** **Render managed PostgreSQL `1c-2g` (or Railway small always-on Postgres on Pro workspace)** for predictable always-on behavior, connection limits documented on pricing page, and separation from app compute.

**Avoid:** Neon/Supabase **free** tiers for production commerce; Render/Railway **free** database tiers.

**Migration compatibility:** Payload migrations in `backend/src/migrations/` — run `payload migrate` once per deploy; verified fresh chain through `20261129_120000_phase115_transactional_hardening`.

**Connection note:** Gift redemption opens a **second** connection pool (`lib/pg-pool.ts`). Size Postgres `max_connections` and consider PgBouncer if scaling replicas.

---

## 5. Production domain architecture

### Current code behavior

- `getAllowedOrigins()` returns **only** `[SERVER_URL, FRONTEND_URL]` (`lib/env.ts`).
- Payload `cors` and `csrf` use the same list (`payload.config.ts`).
- Student API client sends `Origin: pageOrigin()` (`academy-api.js`).
- Cookies: `seham-student` (students), `seham-admin` (staff), separate from Payload admin.

### Proposed architecture (compatible with code **if env aligned**)

| Host | Purpose |
|------|---------|
| `https://sehamlatino.com` | Static site (`seham-studio/`). Meta: `seham-api-base` → `/api/academy/v1` |
| `https://sehamlatino.com/api/*` | **Rewrite/proxy** to backend origin (not in repo today — `vercel.json` only rewrites to static) |
| `https://admin.sehamlatino.com` | Next app: `/os/*`, optional `/admin` for technical Payload |

**Critical constraint:** For `admin.sehamlatino.com`, set `SERVER_URL` and staff flows to that host. For students on `sehamlatino.com`, set `FRONTEND_URL=https://sehamlatino.com` and proxy `/api` so cookies are **first-party** on `sehamlatino.com`.

**Gap (document only):** Supporting **two public browser origins** (www + admin) for student vs staff requires either:
1. **Proxy-only API** on main domain (students), admin subdomain for `/os` only with its own `FRONTEND_URL`/`SERVER_URL`, **or**
2. **Future code change** to allow additional trusted origins (out of scope for 12A).

### Google OAuth redirect (from source)

- Authorize: `GET {SERVER_URL}/api/academy/v1/auth/google`
- Callback: `{SERVER_URL}/api/academy/v1/auth/google/callback` (`lib/google-oauth.ts`)
- Post-login redirect: `{FRONTEND_URL}/account.html` (`auth/google/callback/route.ts`)

**Authorized JavaScript origins (Google Console):** must include the **exact browser origin** used to start OAuth (typically `FRONTEND_URL` or main site if API proxied).

### Payment webhooks (future)

- Must terminate on `SERVER_URL` over HTTPS with `PAYMENT_WEBHOOK_SECRET` verification (adapter not implemented).

### Bunny

- Configure allowed embed domains: `sehamlatino.com`, `www` if used, staging hostnames.

---

## 6. Persistent media storage

**Current state:** `Media` collection with `upload: true` and **no** S3/storage plugin in `payload.config.ts`. Payload 3 defaults to **filesystem** under the app (typically project `media/` directory).

**Risk on PaaS:** Redeploy **without persistent volume** → **loss of uploaded covers/thumbnails**.

**Recommendations (simplest reliable):**
1. **Render persistent disk** attached to web service ($0.25/GB/mo per [Render pricing](https://render.com/pricing)), mount as upload path, **or**
2. **S3-compatible storage** (Cloudflare R2, AWS S3, Backblaze B2) via Payload storage adapter — **preferred for multi-instance** and DR.

**Do not** store lesson MP4s on app server — enforced by collection description and Bunny integration.

**Static marketing assets** in `seham-studio/img/` remain in git/Vercel; distinct from CMS `media`.

---

## 7. Bunny Stream activation checklist

| Step | Status in code | External verification |
|------|----------------|----------------------|
| `BUNNY_LIBRARY_ID` | Read in `getBunnyPlaybackConfig()` | Create library in Bunny dashboard |
| `BUNNY_TOKEN_AUTH_KEY` | Embed signing (`signBunnyEmbedUrl`) | Enable token auth on library |
| `BUNNY_API_KEY` | Optional; lesson sync / admin | API key with stream permissions |
| `BUNNY_PLAYBACK_TOKEN_TTL` | Default 3600s, max 14400 | Tune for UX vs security |
| Map `lessons.bunnyVideoId` | Catalog model | Upload videos; sync metadata |
| Allowed domains | Not in env — Bunny dashboard | Add production + staging domains |
| Direct file URL denial | Bunny policy | Disable hotlinking |
| Player integration | `academy-player.js` + playerjs CDN | Live browser test |
| Progress API | `/me/lessons/:id/progress` | Works without Bunny (fixture isolated) |
| Playback API | Returns 503 if signing missing | **Live test required** |
| Revocation | Entitlement check on each playback/progress | Suspend enrollment → 403 |

**Fixture isolation (production):** Player fixture only on `127.0.0.1`/`localhost` + internal meta — safe for production builds.

---

## 8. Google OAuth activation checklist

| Requirement | Detail |
|-------------|--------|
| Google Cloud project | Client-owned |
| OAuth consent screen | Production + verified app if needed |
| Client ID / Secret | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Redirect URI | **`{SERVER_URL}/api/academy/v1/auth/google/callback`** |
| Authorized origins | Origins from which users click “Sign in with Google” |
| PKCE | Implemented (`createPkcePair`) |
| Email | Requires `email_verified` from Google |
| New users | Creates student; temp password + session cookie |
| Rate limit | In-memory 30/15min per IP on start/callback |
| Unconfigured | Returns `503 oauth_unavailable` |

**Production note:** In-memory OAuth rate limits **do not** span multiple app instances — align with gift PG rate limiting pattern before high traffic.

---

## 9. Transactional email activation checklist

| Item | Current implementation |
|------|------------------------|
| Outbox | `notification-outbox` collection |
| Enqueue | `enqueueNotification()` — idempotent `eventReference` |
| Provider env | `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM` |
| Without provider | Status `not_configured` — **does not claim sent** |
| Templates | `gift-delivery`, `gift-redemption`; generic stub for others |
| Dispatch | `dispatchQueuedEmail()` — **manual** via Academy OS `retryNotification` |
| Provider stub | When configured, logs `email_stub_accepted` and sets `providerReference: console-stub` — **real SDK not wired** |

**Production gaps:**
1. Implement real provider adapter (Resend, Postmark, SendGrid, Amazon SES, etc.).
2. **Scheduled worker or cron** to process `status=queued` rows (none in repo).
3. DNS: SPF, DKIM, DMARC on sending domain (e.g. `mail.sehamlatino.com` or root).
4. Password reset / verify: routes exist (`forgot-password`, `reset-password`) — confirm templates + links use `FRONTEND_URL`.

**Workers:** Render/Railway **cron job** or lightweight background worker calling internal dispatch endpoint — document as **required** for reliable delivery.

---

## 10. Payment provider requirements

**Current state:**
- `PAYMENT_PROVIDER` + `PAYMENT_API_KEY` gate checkout (`assertPaymentProviderAvailable`).
- `getPaymentProviderAdapter()` returns **`null`** even when configured — **no live adapter**.
- Gift checkout fail-closed; course checkout returns 503.

**Required capabilities (client-approved provider):**
- Hosted checkout session
- Server-side payment verification (webhook + idempotency)
- Refund API alignment with `refunds` collection
- Currency support: **ILS, USD, EUR** in schema (client must approve live currencies)
- Gift fulfillment: verified payment → voucher `issued` (not implemented for live)
- Course fulfillment: verified payment → enrollment (pattern exists; payment hook TBD)
- `PAYMENT_WEBHOOK_SECRET` for signature validation
- Test mode credentials separate from production

**Do not enable** `purchasable` flags or live checkout until adapter + UAT complete.

---

## 11. Environment variable inventory

| Name | Purpose | Required | Exposure | Owner |
|------|---------|----------|----------|-------|
| `APP_ENV` | `development` \| `test` \| `production` | **Yes** | Server | DevOps |
| `DATABASE_URL` | PostgreSQL connection | **Yes** | Server only | DB host |
| `PAYLOAD_SECRET` | JWT/crypto (≥32 chars) | **Yes** | Server only | Seham |
| `SERVER_URL` | Backend public URL (OAuth, Payload, webhooks) | **Yes** | Server + OAuth console | DevOps |
| `FRONTEND_URL` | Browser origin for CSRF/CORS + redirects | **Yes** | Server | DevOps |
| `GOOGLE_CLIENT_ID` | OAuth | Optional | Server; ID public in OAuth flow | Google Cloud |
| `GOOGLE_CLIENT_SECRET` | OAuth | Optional | Server only | Google Cloud |
| `BUNNY_LIBRARY_ID` | Stream library | Optional | Server | Bunny |
| `BUNNY_API_KEY` | Stream API | Optional | Server only | Bunny |
| `BUNNY_TOKEN_AUTH_KEY` | Embed signing | Optional | Server only | Bunny |
| `BUNNY_PLAYBACK_TOKEN_TTL` | Token lifetime seconds | Optional | Server | DevOps |
| `PAYMENT_PROVIDER` | stripe/paypal/hyp/... | Optional | Server | Payment vendor |
| `PAYMENT_API_KEY` | API secret | Optional | Server only | Payment vendor |
| `PAYMENT_WEBHOOK_SECRET` | Webhook HMAC | Optional | Server only | Payment vendor |
| `EMAIL_PROVIDER` | Adapter key | Optional | Server | Email vendor |
| `EMAIL_API_KEY` | API secret | Optional | Server only | Email vendor |
| `EMAIL_FROM` | From address | Optional | Server | Email vendor |
| `GIFT_CODE_PEPPER` | Hash pepper | Optional (strongly recommended prod) | Server only | Seham |
| `SEHAM_LESSON_COMPLETION_THRESHOLD` | 0–1 completion ratio | Optional | Server | Seham (client policy) |
| `POSTGRES_*` | Docker Compose local | Dev only | Local | Developer |
| `E2E_PORT`, `SERVER_URL` (e2e) | Playwright | Test only | CI | Developer |
| `FULLSTACK_PORT`, `BACKEND_URL` | Static proxy | Dev only | Local | Developer |
| `PLAYWRIGHT_TEST` | Test harness | Test only | CI | Developer |
| `NODE_OPTIONS` | Build/runtime | Dev/CI | CI | Developer |

**Never commit:** `.env`, `e2e.env` (local secrets).

---

## 12. Backup & disaster recovery

| Asset | Strategy | RPO target | RTO target |
|-------|----------|------------|------------|
| PostgreSQL | Automated daily + PITR (provider) | 24h or PITR minutes | 2–4h (procedural) |
| Payload media | Replicate S3/disk | 24h | 4h |
| Bunny videos | Bunny dashboard / library export | Provider-defined | Re-upload worst case |
| Secrets | Password manager + host secret store | N/A | 1h |
| Git | GitHub remote (client-owned) | 0 | 1h |

**Restore procedure (must be tested once before launch):**
1. Provision new PG instance from backup/PITR.
2. Run `payload migrate` if version skew.
3. Point `DATABASE_URL`, restart backend.
4. Restore media bucket or volume snapshot.
5. Verify `/api/ready`, login, one enrollment, one playback.

**Assumptions needing approval:** retention days, cross-region, who performs restore.

---

## 13. Production security checklist

| Control | Status |
|---------|--------|
| HTTPS everywhere | **Required** at edge |
| `APP_ENV=production` | Disables permissive origin bypass (`request-security.ts`) |
| Secure cookies | Payload auth cookies HttpOnly (student/admin) |
| CSRF | Payload CSRF + origin allow list |
| CORS | Same allow list — **two URL envs only** |
| Rate limiting | Auth: in-memory; Gift redeem: **PostgreSQL** |
| Student email verify | Off in test only (`Students.ts`) |
| GraphQL | Payload default — review exposure on public URL |
| Test fault hooks | `testFailAfterClaim` only if `APP_ENV=test` |
| Player fixtures | Localhost + internal meta only |
| Security headers | Partial on Vercel static; extend for API host |
| CSP | Not centralized — recommend at CDN |
| Dependency audit | `npm audit` reported vulnerabilities — triage before prod |
| Audit logs | Immutable `security-audit-logs` |
| Gift codes | Hashed; pepper in prod |

---

## 14. Monitoring & maintenance (lightweight)

| Signal | Method |
|--------|--------|
| Liveness | `GET /api/health` |
| DB readiness | `GET /api/ready` (checks DB) |
| Errors | Host logs + Sentry (optional) |
| Payments | Reconcile `payments` vs provider dashboard |
| Notifications | Query `notification-outbox` where `failed` |
| Bunny | Playback 503 rate, signing errors |
| Backups | Provider alerts + quarterly restore drill |
| Disk | Media volume usage |

**No Kubernetes recommended** at current scale.

---

## 15. Client account ownership matrix

| Service | Owner | Developer access | Billing | Credentials | Recovery |
|---------|-------|------------------|---------|-------------|----------|
| GitHub repo | **Seham** | Deploy keys / CI | Seham | Seham | Seham |
| Domain/DNS | **Seham** | Limited | Seham | Seham | Seham |
| Vercel (static) | **Seham** | Team invite | Seham | Seham | Seham |
| Backend host | **Seham** | Team invite | Seham | Seham | Seham |
| PostgreSQL | **Seham** | Connection string in vault | Seham | Seham | Seham + provider |
| Media storage | **Seham** | IAM keys | Seham | Seham | Seham |
| Bunny Stream | **Seham** | API keys in vault | Seham | Seham | Bunny support |
| Google Cloud OAuth | **Seham** | Seham invites dev | Seham | Seham | Seham |
| Payment gateway | **Seham** | Test keys only to dev | Seham | Seham | Seham |
| Transactional email | **Seham** | API key scoped | Seham | Seham | Seham |

---

## 16. Verified infrastructure cost estimates

**Pricing sources:** [Render pricing](https://render.com/pricing), [Railway pricing](https://docs.railway.com/pricing) — **verified 2026-11-28**. Vercel/Bunny/email/payment fees: **obtain current quotes at purchase time**; structure below uses Render/Railway published tiers.

### STARTER (one flagship course, ~10 lessons, low concurrent students)

| Line item | Estimate (USD/mo) | Type |
|-----------|-------------------|------|
| Vercel Pro (static + commercial) | Verify at vercel.com/pricing | Fixed |
| Render web `1c-2g` | **$25** | Fixed |
| Render Postgres `1c-2g` + 10 GB | **$40 + ~$3 storage** | Fixed + usage |
| Persistent disk 5 GB (media) | **~$1.25** | Fixed |
| Bunny Stream | Usage-based | Variable |
| Email (e.g. Postmark) | Tiered / per message | Variable |
| **Subtotal infra (excl. Bunny/email/payments)** | **~$70–95/mo** | |

### GROWTH (multiple courses, tens of active students, regular video)

| Line | Estimate |
|------|----------|
| Backend `2c-4g` Render | **$85** |
| Postgres `2c-8g` | **~$100** |
| Storage/bandwidth | +$10–40 |
| Bunny | Dominant variable cost |

### SCALE (higher concurrency, large library)

| Line | Estimate |
|------|----------|
| Backend scale-up / second instance | **$175+** |
| Postgres `4c-16g` | **$200+** |
| Connection pooler | Required |
| Bunny CDN egress | Primary cost driver |

**Payment processing:** Provider fees (e.g. % + fixed) — **not** infrastructure.

**Developer maintenance:** Budget separately (retainer or hourly).

---

## 17. Deployment roadmap (implementation order)

1. Client accounts: domain, GitHub, Vercel, backend host, Postgres, Bunny, Google, email (pending payment).
2. Provision **PostgreSQL**; run migrations from `c4dc31e`; seed only non-production data.
3. Configure **secrets** in host (no `.env` in image).
4. Deploy **backend**; verify `/api/ready`.
5. Attach **media persistence** (disk or S3); smoke-test cover upload in `/os`.
6. Deploy **static** to Vercel; add **API rewrites** to backend (not in current `vercel.json`).
7. Set `FRONTEND_URL` / `SERVER_URL`; test student login + CSRF.
8. Point **admin** subdomain to backend; test `/os` login.
9. **Google OAuth** production consent + live test.
10. **Bunny** domain allowlist + live playback on one lesson.
11. **Email** provider + DNS + dispatch cron + password reset test.
12. **Payment** adapter (post-approval) in test mode only.
13. Security pass: headers, rate limits, backup restore drill.
14. Client UAT on staging hostnames.
15. Production cutover DNS (after approval).

**Dependencies:** DB before app; app before OAuth webhooks; email worker before launch comms; payment last.

---

## 18. Rollback strategy

| Failure | Rollback |
|---------|----------|
| Bad backend deploy | Revert to previous image/release; DB unchanged |
| Bad migration | Restore PG from pre-migrate snapshot; redeploy prior app version |
| DNS cutover issues | Revert DNS to previous static; disable API rewrites |
| Payment misconfig | Disable `PAYMENT_API_KEY`; checkout stays 503 |
| Email spam/bounce | Pause worker; set provider to dry-run |

Keep **staging** environment mirroring production for rehearse.

---

## 19. Remaining blockers

1. Payment provider choice + adapter implementation.
2. Email provider + automated dispatch worker.
3. Production **API same-origin** Vercel rewrites (config not present).
4. **Multi-origin** policy if admin and www both issue student cookies.
5. Payload **media** durability on PaaS.
6. Bunny live verification on production domain.
7. Google OAuth production verification.
8. Client commercial policies (prices, gift expiration, refund→revoke).
9. `GIFT_CODE_PEPPER` and `PAYLOAD_SECRET` production rotation runbooks.
10. Load testing not performed — connection pool sizing unvalidated at scale.

---

## 20. Prior reports consulted

- `SEHAM_TRANSACTIONAL_HARDENING_REPORT.md` — transactional integrity, verdict matrix
- `SEHAM_GIFT_COMMERCE_REPORT.md` — gift commerce scope
- `backend/docs/FULLSTACK_DEVELOPMENT.md` — proxy architecture
- `backend/docs/GIFT_REDEMPTION_ARCHITECTURE.md`, `TRANSACTIONAL_EMAIL_SETUP.md`
- Phase 10 checkpoint `62b8f91` (learning progress) — referenced in hardening report

---

## 21. Final launch-readiness verdict

| Domain | Verdict |
|--------|---------|
| **Authentication** | **CONDITIONAL** — code ready; OAuth prod + email reset delivery unverified |
| **Entitlements** | **READY** (tested) |
| **Video security backend** | **CONDITIONAL** — signing implemented; Bunny live + domains pending |
| **Learning progress** | **READY** |
| **Commerce engine** | **CONDITIONAL** — schema/services; **no payment adapter** |
| **Gift redemption** | **CONDITIONAL** — hardened; issuance requires verified payment |
| **Transactional integrity** | **CONDITIONAL** — PG redemption ready; payment/email external |
| **Administrative operations** | **CONDITIONAL** — Academy OS operational; needs prod DB + media |
| **Notification infrastructure** | **NOT READY** — outbox yes; provider + worker missing |
| **External services** | **BLOCKED** — not provisioned/verified |
| **Payment integration** | **BLOCKED** |

**Overall platform:** **NOT READY** for live financial transactions or guaranteed email delivery. **CONDITIONAL** for a **limited beta** (manual enrollments, no checkout) after infra + Bunny + DB backup restore drill only.

---

*End of Phase 12A audit — read-only; no repository or infrastructure changes were made.*