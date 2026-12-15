# Frontend catalog integration (Phase 04 — contract only)

The approved `seham-studio/` static site remains **unchanged** in Phase 04. This document describes how future wiring should load catalog data from Seham Academy OS.

## Base URL

Production (example): `https://api.sehamlatino.com` or same-origin proxy `/api/academy/v1/`.

Development: `http://localhost:3000/api/academy/v1/`.

## Localization

Pass `?locale=ar` or `?locale=en` on all catalog reads. Default server behavior: `ar` unless `Accept-Language` starts with `en`.

## Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/courses` | Public catalog list (published + coming soon, `visibility=public`) |
| GET | `/courses/:slug` | Course detail + display prices (minor units) + access duration |
| GET | `/courses/:slug/syllabus` | Published lesson metadata only (no Bunny IDs; `playable` = asset readiness) |

## Mapping to static pages

| Static page | Future data source |
|-------------|-------------------|
| `index.html` featured block | `GET /courses?locale=…` → `featured === true` |
| `online-course.html` | `GET /courses/bachata-lady-style?locale=…` |
| `lesson.html` syllabus list | `GET /courses/bachata-lady-style/syllabus?locale=…` |
| `checkout.html` currency toggles | `displayPrices` from course detail (`amountMinor` / `displayAmount`) — keep current UI until checkout phase |
| Homepage “Coming to the Academy” | courses with `status: coming_soon` |

**Do not** confuse `register.html` (in-person Haifa class mailto flow) with online student accounts.

## Prices

Server authoritative minor units:

- ILS **33500** (₪335)
- USD **11000** ($110)
- EUR **9500** (€95) — shown on checkout via `studio.js`, not on all hero blocks

`purchasable` remains **false** until payment phase — static “Review purchase” CTAs must not call a live checkout API yet.

## Caching

Public catalog responses use short shared cache (`max-age=60`). Do not cache authenticated student/library responses in the same cache key.

## Bunny / playback

Syllabus responses never include `bunnyVideoId`. `playable` reflects whether a stream asset is configured; authorization and signed URLs remain on the student playback API.