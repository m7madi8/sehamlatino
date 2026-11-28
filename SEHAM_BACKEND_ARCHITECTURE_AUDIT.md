# SEHAM LATINO — Backend Architecture, Integration & Production Readiness Audit

**Phase:** 01 — Read-only technical audit  
**Audit date:** 2026-11-28  
**Repository:** `SEHAM-LATINO-FRONTEND` (GitHub: `m7madi8/sehamlatino`)  
**Auditor role:** Architecture review based on repository evidence only (no runtime deployment tests, no external account access).

---

## 1. Executive summary

Seham Latino today is a **production-grade static marketing and learning UI** (`seham-studio/`) deployed via **Vercel** (`vercel.json` → `/seham-studio/*`), paired with a **separate, uninitialized Payload CMS 3 scaffold** (`backend/`) that is **not wired to the public site**.

| Layer | Verdict |
|--------|---------|
| Public website (AR/EN) | **Operational as static frontend** — rich UX, no server data |
| Student auth, library, payments, video entitlement | **Not implemented** (demonstration copy + mailto flows) |
| Admin / operations dashboard | **Payload default admin only** (Users + Media template) |
| Bunny Stream | **Not referenced in code** |
| Payment gateway | **Not integrated** |

**Classification (overall platform):** **C — Partially implemented backend** + **A — Frontend-only production path** for the live marketing site.

**Production readiness (digital academy):** **Not ready.** Launching paid online courses with enforced access requires Phases 02–12 below.

**Recommended foundation:** **Option C — Hybrid:** extend **Payload CMS 3 + PostgreSQL** (already present) for content, catalog, users, orders, and enrollments; add **custom API routes** for Bunny signed playback, checkout, and webhooks; keep **existing static HTML/CSS** and integrate via fetch + cookies (minimal visual change).

---

## 2. Actual backend status

### Evidence-based classification

| Option | Applies? | Evidence |
|--------|----------|----------|
| A. Frontend only | **Yes (deployed path)** | `vercel.json` serves only `seham-studio/`; no API proxy |
| B. Mock backend | **Yes (UX)** | `library.html`, `account.html`, `lesson.html`, `checkout.html` state limitations in copy; prices in `studio.js` |
| C. Partial backend | **Yes** | `backend/` Payload + Postgres adapter; collections `users`, `media` only |
| D. Functional backend needing integration | **No** | No domain collections, no custom business APIs except sample `my-route` |
| E. Production-ready backend | **No** | Template README; docker-compose still Mongo-oriented |

**Conclusion:** Treat **`backend/` as a scaffold to complete**, not as a running academy platform. Treat **`seham-studio/` as the approved customer-facing product** until APIs exist.

---

## 3. Repository structure

```
/
├── seham-studio/          # Production static site (AR root + en/)
│   ├── *.html             # 18 AR pages + 18 EN mirrors (36 production HTML files)
│   ├── css/, js/, img/, assets/, fonts/, vendor/
│   ├── dev/               # Non-production previews
│   └── tools/             # Image/cache maintenance scripts
├── backend/               # Payload 3 + Next.js app (not deployed with Vercel frontend)
├── vercel.json            # Static rewrites to seham-studio
├── docs/                  # Motion/performance QA reports
├── archive/               # Legacy Kajabi/homepage bundles (.gitignore excludes /archive from deploy context)
├── README.md              # Documents split: frontend vs backend
└── SEHAM_BACKEND_ARCHITECTURE_AUDIT.md  # This file
```

**Not found in repo:** Supabase, Firebase, Express-only API, GraphQL client in frontend, Stripe/PayPal SDK, Bunny SDK, WordPress/WooCommerce runtime (only legacy assets under `archive/`).

---

## 4. Existing technology stack

| Area | Technology | Version / notes | Evidence |
|------|------------|-----------------|----------|
| Public frontend | Static HTML, CSS, vanilla JS | — | `seham-studio/*.html`, `js/studio.js` |
| Motion | Lenis, optional GSAP path | `vendor/lenis.min.js` | `studio.js` MOTION_PROFILE |
| Hosting | Vercel static | — | `vercel.json` |
| Backend app | Next.js + Payload CMS | Next `16.4.6`, Payload `3.94.2` | `backend/package.json` |
| Database (configured) | PostgreSQL via `@payloadcms/db-postgres` | — | `backend/src/payload.config.ts` |
| Database (docker compose) | MongoDB (template default) | **Misaligned** with config | `backend/docker-compose.yml` |
| Admin UI | Payload built-in `/admin` | — | `backend/src/app/(payload)/admin/` |
| APIs exposed | Payload REST `/api/*`, GraphQL | Default | `backend/src/app/(payload)/api/` |
| Tests | Vitest + Playwright | Template-level | `backend/tests/` |

---

## 5. Frontend integration inventory

### 5.1 Production pages (AR + EN)

| Page | Status | Behavior | API / storage | Missing backend |
|------|--------|----------|---------------|-----------------|
| Marketing (`index.html`) | **Frontend demo** | Static content, hero video file | None | CMS optional |
| `online-course.html` | **Frontend demo** | Syllabus, hardcoded meta, promo video | None | Course API, dynamic price |
| `courses.html` | **Frontend demo** | Catalog presentation | None | Published courses API |
| `checkout.html` | **Frontend demo** | Hardcoded ₪335 / $110 / €95 toggle | `studio.js` `orderPrices` object | Orders, payment session |
| `register.html` | **Partial** | In-person waitlist form → **mailto** | Inline script | Student signup API |
| `account.html` | **Frontend demo** | Copy: no passwords collected | None | Auth session, profile |
| `library.html` | **Frontend demo** | Explicit: does not show real purchases | None | Enrollments API |
| `lesson.html` | **Frontend demo** | Locked static image; lesson list in HTML | `studio.js` toggles titles | Playback token, progress |
| `membership.html` | **Frontend demo** | Informational | None | Subscriptions (if offered) |
| `gift.html` + modal | **Partial UI** | `gift-experience.js`: selection event only; no payment | Custom event `seham:gift-selected` | Gift products, orders |
| `contact.html` | **Frontend demo** | mailto links | None | Optional contact API |
| `privacy.html`, `accessibility.html`, `faq.html`, `videos.html` | **Static** | Content in HTML | None | CMS optional |

**Google OAuth:** **Not present** (grep: no Google auth URLs or client IDs in `seham-studio/`).

**localStorage / sessionStorage:** **Not used** for auth or progress in `seham-studio/js/*.js` (only font loading in `studio.js`).

### 5.2 Frontend → backend matrix (summary)

| Capability | FE status | BE status | Integration |
|------------|-----------|-----------|-------------|
| Auth login/register | Links only | Payload admin users only | **None** |
| Course catalog | HTML | No `courses` collection | **None** |
| Checkout / pay | UI + mailto/register redirect | No commerce | **None** |
| Library | Static card | No enrollments | **None** |
| Lesson player | Placeholder | No playback route | **None** |
| Admin academy ops | N/A | Template admin | **None** |
| Gift purchase | Modal UI | None | **None** |

---

## 6. Database assessment

### 6.1 Existing schema (Payload-generated)

From `backend/src/payload.config.ts` and `backend/src/payload-types.ts`:

| Collection | Fields (business) | Purpose today |
|------------|-------------------|---------------|
| `users` | `email`, `password` (auth) | **Admin/CMS operators only** |
| `media` | Upload metadata | Generic file storage |
| System | `payload-migrations`, KV, preferences, locks | Framework |

**No migrations** for academy entities in repo (only Payload system tables after first boot).

### 6.2 Entity coverage matrix

| Entity | Implemented | Notes |
|--------|-------------|-------|
| Users (students) | **No** | Only Payload `users` (intended admin) |
| Students profile | **No** | — |
| Administrators | **Partial** | Same `users` collection |
| Courses | **No** | Content only in HTML |
| Lessons | **No** | 10 lessons hardcoded in `lesson.html` |
| Enrollments | **No** | — |
| Orders | **No** | — |
| Order items | **No** | — |
| Payments | **No** | — |
| Refunds | **No** | — |
| Lesson progress | **No** | — |
| Gift vouchers | **No** | — |
| Gift orders | **No** | — |
| Contact messages | **No** | mailto |
| Waiting list | **No** | mailto on register |
| In-person classes / bookings | **No** | — |
| Site content (i18n) | **No** | HTML duplication AR/EN |
| Audit logs | **No** | — |

### 6.3 Proposed relational model (Mermaid ER)

```mermaid
erDiagram
  USER ||--o| STUDENT_PROFILE : has
  USER ||--o{ ENROLLMENT : owns
  USER ||--o{ ORDER : places
  USER ||--o{ LESSON_PROGRESS : tracks
  USER ||--o{ GIFT_PURCHASE : buys

  COURSE ||--{ LESSON : contains
  COURSE ||--o{ ENROLLMENT : grants
  COURSE ||--o{ ORDER_ITEM : sold_as

  ORDER ||--|{ ORDER_ITEM : contains
  ORDER ||--o| PAYMENT : settles
  ORDER ||--o{ REFUND : may_have

  LESSON ||--o{ LESSON_PROGRESS : progress_on
  LESSON }o--|| BUNNY_VIDEO : references

  GIFT_PRODUCT ||--o{ GIFT_PURCHASE : instantiates
  GIFT_PURCHASE ||--o| GIFT_REDEMPTION : redeems

  USER {
    uuid id PK
    string email UK
    string password_hash
    enum role "owner|admin|student"
    timestamptz created_at
  }

  COURSE {
    uuid id PK
    string slug UK
    jsonb title_i18n
    jsonb description_i18n
    int price_ils_cents
    int price_usd_cents
    enum status "draft|published|coming_soon"
    int access_days
  }

  LESSON {
    uuid id PK
    uuid course_id FK
    int sort_order
    string bunny_video_id
    int duration_sec
    bool preview_allowed
  }

  ENROLLMENT {
    uuid id PK
    uuid user_id FK
    uuid course_id FK
    uuid order_id FK
    enum status "active|expired|revoked"
    timestamptz starts_at
    timestamptz ends_at
  }

  ORDER {
    uuid id PK
    string reference UK
    enum status "pending|processing|paid|failed|cancelled|refunded"
    int total_cents
    char(3) currency
  }

  PAYMENT {
    uuid id PK
    uuid order_id FK
    string provider
    string provider_ref UK
    enum status
  }

  LESSON_PROGRESS {
    uuid id PK
    uuid user_id FK
    uuid lesson_id FK
    int position_sec
    bool completed
    timestamptz updated_at
  }
```

**Indexes (recommended):** `enrollment(user_id, course_id)`, `order(reference)`, `payment(provider_ref)`, `lesson_progress(user_id, lesson_id)` unique, `course(slug, status)`.

---

## 7. Authentication assessment

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Student registration | **Not implemented** | `account.html`, `register.html` disclaimers |
| Email/password login | **Not implemented** | No login form fields |
| Google OAuth | **Not implemented** | No OAuth config |
| Session cookies | **Not implemented** on public site | — |
| Password recovery | **Not implemented** | — |
| Protected pages | **None** (all HTML public) | — |
| Payload admin auth | **Available when backend runs** | `Users` collection `auth: true` |

Payload uses framework password handling when enabled; **no student-facing auth** exists.

**Security note:** Frontend correctly states passwords are not collected (`account.html`); there is **no false sense of security**, but also **no access control**.

---

## 8. Role and permission matrix (proposed)

| Resource | GUEST | STUDENT | ADMIN | OWNER |
|----------|-------|---------|-------|-------|
| Public marketing | Read | Read | Read | Read |
| Course marketing pages | Read | Read | Read | Read |
| Own profile | — | CRUD self | — | — |
| Own orders | — | Read self | Read all | Read all |
| Own enrollments | — | Read self | CRUD | CRUD |
| Lesson playback token | — | If enrolled | — | — |
| Lesson progress write | — | Own only | Read all | Read all |
| Catalog admin | — | — | CRUD | CRUD |
| Revenue reports | — | — | Read | Read |
| User admin | — | — | Limited | Full |
| Refunds | — | — | Initiate | Approve |

**Enforcement:** All checks must occur in **backend** (Payload access control + custom endpoints). Static HTML must not gate secrets.

---

## 9. Course management architecture

**Today:** Single Bachata Lady Style course described in HTML (`online-course.html`, `index.html`, `lesson.html`) — **10 lessons**, **3.5 hours**, **12 months access** (marketing copy; **not enforced**).

**Backend need:** `courses` and `lessons` collections with:

- `title` / `description` localized (ar, en)
- `slug`, `status`, `prices` (multi-currency minor units)
- `accessDurationDays` (client must confirm 12-month rule)
- `lessons[]` ordered, `bunnyVideoId`, `duration`, `isPreview`

Avoid hardcoding “10 lessons” in schema; use **relational lessons** with sort index.

---

## 10. Enrollment architecture

**Required flow:**

1. Verified `paid` order (or admin grant) → create `enrollment` (idempotent on `order_id` + `course_id`).
2. Library API returns only **active** enrollments (`ends_at > now`, `status = active`).
3. Expired enrollments: show history but **deny playback**.

**Today:** `library.html` line ~65 states UI does not reflect real purchases → **no enrollment store**.

---

## 11. Bunny Stream security architecture

**Repository search:** No `bunny`, `iframe.mediadelivery`, `video.bunny`, signing tokens, or library IDs in `seham-studio/` or `backend/`.

Promo video uses local/marketing MP4 (`assets/video/Mixxxx.mp4`, gitignored) — **not** Bunny.

**Target architecture:**

```mermaid
sequenceDiagram
  participant B as Browser
  participant API as Backend API
  participant DB as PostgreSQL
  participant BN as Bunny Stream

  B->>API: GET /api/lessons/:id/playback (cookie session)
  API->>DB: Validate user + enrollment + lesson
  API->>API: Sign embed URL or token (server secret)
  API-->>B: { embedUrl, expiresAt } (short TTL)
  B->>BN: Player loads embed (domain allowlist)
```

| Control | Recommendation |
|---------|----------------|
| API key / signing key | **Server env only** (`BUNNY_*`) |
| Token TTL | 1–4 hours, single-lesson scope |
| Domain restriction | Bunny dashboard + referer checks |
| Direct MP4 URLs | Never expose in API response |
| `/api/lessons/playback` | **Missing** |

---

## 12. Lesson progress architecture

**Today:** `lesson.html` updates **DOM only** via `lesson-select` buttons (`studio.js`); **no persistence**.

**Recommended:**

- Client: save progress on `pause`, `ended`, navigation; throttle to ≥30s while playing.
- `PUT /api/lessons/:id/progress` with `{ positionSec, completed }`
- Server: upsert `lesson_progress` for **authenticated user only**
- Resume: `GET /api/courses/:id/progress`

---

## 13. Commerce and order architecture

**Hardcoded pricing evidence:**

- `seham-studio/js/studio.js` lines ~1063–1064: `{ ILS: "₪335", USD: "$110", EUR: "€95" }`
- `index.html`, `checkout.html`, `online-course.html` duplicate amounts in markup

**Checkout flow today:** `checkout.html` → `register.html` (in-person mailto) or informational CTAs — **no order record, no payment**.

**Order lifecycle:** Implement `pending` → `processing` → `paid` | `failed` | `cancelled` | `refunded` with **server-side price** from DB at checkout creation.

---

## 14. Payment gateway readiness

| Item | Status |
|------|--------|
| Provider selected in code | **None** |
| Webhooks | **None** |
| Server verification | **None** |
| Test/production modes | **N/A** |

**Client decision required:** Provider (e.g. Israeli/international card processor), currencies, refund policy.

Architecture: create **pending order** → provider session → **webhook** verifies amount/currency → **idempotent** enrollment creation.

---

## 15. Gift system readiness

**UI:** Three programs in gift modal (`private-lesson`, `in-person-course`, `online-course`) — `gift-experience.js` fires `seham:gift-selected`; **no checkout**.

**Backend:** Needs `gift_products`, purchases, redemption codes, optional manual fulfillment flags for private/in-person.

**Prices / expiry:** Not in repo → **business approval**.

---

## 16. Admin dashboard assessment

| Module | Status |
|--------|--------|
| A. Overview KPIs | **Missing** |
| B. Students | **Missing** (only Payload users) |
| C. Orders | **Missing** |
| D. Courses | **Missing** |
| E. Lessons / Bunny refs | **Missing** |
| F. Gifts | **Missing** |
| G. Content (i18n) | **Missing** (HTML manual) |
| H. Reports | **Missing** |
| I. Settings | **Missing** |
| J. Audit log | **Missing** |

**What exists:** Payload **template** admin at `/admin` (users, media) — `backend/tests/e2e/admin.e2e.spec.ts`.

---

## 17. Recommended admin architecture

| Option | Fit for Seham Latino |
|--------|----------------------|
| A. Payload-only | Good for content + CRUD; weak for payments KPIs without custom views |
| B. Custom dashboard only | High build cost; duplicates CMS features |
| **C. Hybrid (recommended)** | **Payload** for courses, lessons, media, gifts, users + **custom admin views** or linked internal pages for orders/revenue |

Rationale: `backend/` already started; client needs non-technical content edits; business modules extend Payload rather than replace.

---

## 18. Proposed API contract (status = all **Missing** unless noted)

Base URL assumption: `https://api.sehamlatino.com` (or same-origin `/api` if proxied).

| Method | Route | Auth | Purpose | Status |
|--------|-------|------|---------|--------|
| POST | `/api/auth/register` | Public | Student signup | Missing |
| POST | `/api/auth/login` | Public | Session cookie | Missing |
| POST | `/api/auth/logout` | Student | Clear session | Missing |
| POST | `/api/auth/forgot-password` | Public | Email reset | Missing |
| GET | `/api/auth/oauth/google/callback` | Public | OAuth | Missing |
| GET | `/api/me` | Student | Profile + role | Missing |
| GET | `/api/courses` | Public | Published catalog | Missing |
| GET | `/api/courses/:slug` | Public | Detail + syllabus outline | Missing |
| GET | `/api/me/library` | Student | Enrollments | Missing |
| GET | `/api/lessons/:id/playback` | Student | Bunny signed payload | Missing |
| GET | `/api/courses/:id/progress` | Student | Progress map | Missing |
| PUT | `/api/lessons/:id/progress` | Student | Upsert progress | Missing |
| POST | `/api/checkout/sessions` | Student/Guest | Create pending order | Missing |
| GET | `/api/orders/:ref` | Student | Order status | Missing |
| POST | `/api/webhooks/payments` | Provider | Verify payment | Missing |
| POST | `/api/gifts/checkout` | User | Gift purchase | Missing |
| POST | `/api/contact` | Public | Rate-limited message | Missing |
| GET | `/api/admin/reports/summary` | Admin | Revenue KPIs | Missing |

Payload REST (`/api/users`, `/api/media`) exists **when backend runs** — not for students.

---

## 19. Security findings

| ID | Severity | Finding | Location | Remediation |
|----|----------|---------|----------|-------------|
| S1 | **High** | No server-side authorization for learning content | All lesson/library pages public | Enforce enrollment on playback API |
| S2 | **High** | Client-trusted pricing | `studio.js` `orderPrices` | Server price at checkout |
| S3 | **Medium** | Marketing MP4 in repo path (gitignored) may be deployed manually | `.gitignore`, Vercel | Use Bunny only for paid content |
| S4 | **Medium** | Split deploy: static site has no CSP/API origin policy documented | — | Define CSP + CORS at API |
| S5 | **Low** | `PAYLOAD_SECRET` empty string fallback if unset | `payload.config.ts` `process.env.PAYLOAD_SECRET \|\| ''` | Fail fast on boot |
| S6 | **Low** | Docker compose documents Mongo while app uses Postgres | `docker-compose.yml` | Align compose with Postgres |
| S7 | **Info** | PII in mailto registration leaves device | `register.html` script | Optional server-side waitlist |

**No live secrets** found in tracked files (only placeholders in `backend/.env.example`). **`.env` gitignored** in `backend/.gitignore`.

**IDOR / XSS / CSRF:** Not applicable on static read-only pages; **become critical** once APIs accept cookies without CSRF tokens on mutating routes.

---

## 20. Environment configuration inventory

| Variable | Purpose | Server | Required | Configured in repo |
|----------|---------|--------|----------|-------------------|
| `DATABASE_URL` | Postgres connection | Server | Yes | Example only |
| `PAYLOAD_SECRET` | JWT/session crypto | Server | Yes | Example only |
| `NEXT_PUBLIC_SERVER_URL` | Payload URLs | Mixed | Prod | Not in example |
| `GOOGLE_CLIENT_ID/SECRET` | OAuth | Server | If OAuth | Missing |
| `BUNNY_LIBRARY_ID` | Stream | Server | Yes | Missing |
| `BUNNY_API_KEY` | Management | Server | Yes | Missing |
| `BUNNY_TOKEN_AUTH_KEY` | Signing | Server | Yes | Missing |
| `PAYMENT_*` | Provider | Server | Yes | Missing |
| `SMTP_*` / email API | Transactional email | Server | Launch | Missing |
| `FRONTEND_URL` | CORS, redirects | Server | Yes | Missing |
| `COOKIE_DOMAIN` | Session scope | Server | Prod | Missing |

Root `.gitignore` does **not** list `.env` (only `backend/` ignores `.env`). **Recommendation:** add root `.env` ignore if env files are ever placed at monorepo root.

---

## 21. Email and notifications

**Existing:** mailto only (`register.html`, `contact.html`).

**Launch-critical (recommended):**

- Purchase confirmation
- Course access granted
- Password reset (if email/password auth)

**Optional:** gift recipient email, admin new-order alert.

Use transactional provider (Resend, SendGrid, Postmark, etc.) — **not chosen in repo**.

---

## 22. Deployment architecture

**Current (proven):**

- **Frontend:** Vercel → static `seham-studio/` (`README.md`, `vercel.json`)
- **Backend:** Not connected to Vercel project in repo

**Recommended target:**

```mermaid
flowchart LR
  subgraph users [Users]
    WEB[Browser]
  end
  subgraph vercel [Vercel]
    STATIC[seham-studio static]
  end
  subgraph api_host [API host e.g. Railway/Fly/Render/VPS]
    NEXT[Next.js + Payload]
  end
  subgraph data [Data]
    PG[(PostgreSQL)]
  end
  subgraph cdn [Bunny]
    STREAM[Bunny Stream]
  end
  WEB --> STATIC
  WEB --> NEXT
  NEXT --> PG
  NEXT --> STREAM
```

- `sehamlatino.com` → Vercel (unchanged design)
- `api.sehamlatino.com` → Backend (or Vercel serverless if adapted — Payload typically needs Node host with Postgres)
- `admin.sehamlatino.com` → Payload admin (or `/admin` on API domain)

**Simplest path:** Keep static frontend; host Payload on managed Node + **Neon/Supabase Postgres** or **Railway Postgres**; CORS + HttpOnly cookies with `SameSite=Lax` (same-site if subdomain cookie).

---

## 23. Infrastructure cost estimation

**Assumptions (2026-11-28):** Public list prices change; treat as order-of-magnitude. Bunny and payment fees are **usage-based**.

### Scenario comparison (monthly USD, excl. payment % fees)

| Component | STARTER | GROWTH | SCALE |
|-----------|---------|--------|-------|
| Vercel (frontend) | $0 Hobby | $20 Pro | $20+ |
| API host (1 small instance) | $7–15 | $25–40 | $80–150 |
| PostgreSQL managed | $0–19 | $25–50 | $100+ |
| Backups | Included/low | $5–10 | $20+ |
| Bunny Stream storage ~4h video | ~$5–15 | ~$5–15 | + per new course |
| Bunny delivery (100–500 GB/mo) | $1–5 | $10–40 | $50–200+ |
| Email (1k–5k/mo) | $0–20 | $20 | $50+ |
| **Est. fixed infra subtotal** | **~$15–60** | **~$105–175** | **~$300–600+** |

**ILS rough conversion:** multiply USD × ~3.7 (check FX at procurement).

**Payment processing:** Typically **2.9% + fixed** (varies by provider and IL cards) — not included.

**Labor:** Ongoing maintenance, content uploads, support — separate from hosting.

---

## 24. Data migration assessment

| Source | In repo? | Usable for migration |
|--------|----------|----------------------|
| Legacy Kajabi bundle | `archive/seham-curated-kajabi/` (not deployed) | Reference only |
| WooCommerce/WordPress | **Not in repo** | Unknown — need client export |
| Existing Bunny library | **Not in repo** | Client must provide video IDs + library access |
| Student passwords from old LMS | N/A | **Cannot migrate hashes** without algorithm match; plan reset/OAuth |

**Required from client:** Bunny dashboard access, prior sales/export CSV, decision on honoring legacy entitlements.

---

## 25. System data flows (Mermaid)

### Platform architecture

```mermaid
flowchart TB
  subgraph Public
    FE[Static HTML seham-studio]
  end
  subgraph TrustBoundary[Trusted backend]
    API[Payload + custom routes]
    DB[(PostgreSQL)]
  end
  subgraph External
    PAY[Payment provider]
    BUN[Bunny Stream]
    EMAIL[Email provider]
  end
  FE -->|HTTPS JSON + cookies| API
  API --> DB
  API --> PAY
  API --> BUN
  API --> EMAIL
  PAY -->|Webhook| API
```

### Purchase → enrollment

```mermaid
sequenceDiagram
  participant S as Student
  participant FE as Frontend
  participant API as Backend
  participant PAY as Payment
  participant DB as DB

  S->>FE: Checkout
  FE->>API: POST /checkout/sessions
  API->>DB: Insert order pending
  API->>PAY: Create payment session
  PAY-->>S: Hosted payment
  PAY->>API: Webhook paid
  API->>DB: Update order paid
  API->>DB: Create enrollment idempotent
  S->>FE: Library
  FE->>API: GET /me/library
  API-->>FE: Enrolled courses
```

---

## 26. Implementation gap analysis (excerpt)

| Feature | Status | Priority | Complexity |
|---------|--------|----------|------------|
| Postgres + Payload boot aligned | Partial | P0 | Low |
| Student auth + sessions | Missing | P0 | Medium |
| Courses/lessons in DB | Missing | P0 | Medium |
| Bunny playback API | Missing | P0 | Medium |
| Checkout + webhooks | Missing | P0 | High |
| Enrollments | Missing | P0 | Medium |
| Frontend API wiring (minimal) | Missing | P1 | Medium |
| Lesson progress | Missing | P1 | Medium |
| Gift commerce | Missing | P2 | Medium |
| Admin KPIs | Missing | P2 | Medium |
| CMS for marketing sections | Missing | P3 | Medium |

---

## 27. Required client decisions

1. **Payment provider** and supported currencies (ILS primary? USD display only?).
2. **Confirm 12-month access rule** and refund policy.
3. **Google OAuth** — required at launch or phase 2?
4. **Student email/password** vs magic link vs OAuth-only.
5. **Gift products:** pricing, expiry, manual vs automated fulfillment.
6. **Legacy customer honor** from old platform.
7. **Bunny:** library ID, signing method, allowed domains.
8. **Admin:** who uses Payload vs need Hebrew/Arabic admin UX.
9. **Hosting region** (EU vs IL latency).

---

## 28. Recommended implementation roadmap

| Phase | Objective | Key deliverables | Acceptance |
|-------|-------------|------------------|------------|
| **02** | Backend foundation | Postgres aligned, env, deploy API host | Health + admin login |
| **03** | Auth + RBAC | Student users, sessions, roles | Protected `/api/me` |
| **04** | Courses/lessons | Collections, seed Bachata course | API matches syllabus |
| **05** | Enrollments + library API | Grant/revoke, expiry job | Library reflects DB |
| **06** | Bunny playback | Signed embed endpoint | No secret in FE |
| **07** | Orders | Server pricing, checkout session | Order records |
| **08** | Payments | Webhooks, idempotent enroll | Test mode E2E |
| **09** | Admin ops | Payload views + order list | Client can publish course |
| **10** | Progress | Throttled saves, resume | Cross-device resume |
| **11** | Gifts + email | Products + notifications | Gift purchase E2E |
| **12** | Hardening + launch | Security review, monitoring | Pen test checklist |

**Risk:** Parallel static HTML + API duplication until selective page wiring; mitigate with **single source** for prices/syllabus on API-driven fragments or incremental JSON injection without redesign.

---

## 29. Production-readiness verdict

| Surface | Verdict |
|---------|---------|
| Marketing website (static) | **Ready** on Vercel for brand and funnel UX |
| Online academy (paid, secure video, accounts) | **Not ready** |
| Backend in repo | **Scaffold only** — complete before integration |
| Operations (orders, students, reporting) | **Not ready** |

**Overall:** Proceed with **Phase 02** immediately after client decisions on payments and Bunny credentials. **Do not** expose paid lesson video URLs on the static site without backend entitlement checks.

---

## 30. Evidence index (key files)

| Topic | Path |
|-------|------|
| Vercel static deploy | `vercel.json`, `README.md` |
| Hardcoded prices | `seham-studio/js/studio.js` |
| Library disclaimer | `seham-studio/library.html` |
| Lesson preview lock | `seham-studio/lesson.html` |
| Checkout without payment | `seham-studio/checkout.html` |
| Register mailto | `seham-studio/register.html` (inline script) |
| Gift modal hook | `seham-studio/js/gift-experience.js` |
| Payload config | `backend/src/payload.config.ts` |
| Collections | `backend/src/collections/Users.ts`, `Media.ts` |
| Docker mismatch | `backend/docker-compose.yml` |
| Env template | `backend/.env.example` |
| Sample API route | `backend/src/app/my-route/route.ts` |

---

*End of Phase 01 audit. No repository files were modified except this report.*