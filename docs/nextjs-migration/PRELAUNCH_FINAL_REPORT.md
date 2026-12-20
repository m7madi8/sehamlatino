# Pre-launch closure — membership, 404, audit

**Date:** 2026-12-12

## 1. membership.html

| Locale | Path | Behavior |
|--------|------|----------|
| AR | `/membership.html` | **307** → `/index.html?membership=open` |
| EN | `/en/membership.html` | **307** → `/en/index.html?membership=open` |

Original static files used client `location.replace("index.html?membership=open")` (EN relative → `/en/index.html?...`). Server redirect preserves `membership=open` and locale.

**Routes:** `(studio-rtl)/membership.html/route.ts`, `(studio-ltr)/en/membership.html/route.ts`

## 2. 404.html

| Path | Status | Body |
|------|--------|------|
| `/404.html` | **404** | Verbatim `seham-studio/404.html` (SHA-256 verified) |

**Unknown `*.html`** (not in route map, not `/api`, `/admin`, `/os`): `src/middleware.ts` rewrites to `/404.html` → same **404** + Arabic studio page.

**Helper:** `createStudioFileGet()` in `create-studio-route.ts`

**Limit:** Paths **without** `.html` (e.g. `/random-slug`) still use Next’s default not-found UI, not the studio 404 (map has no EN 404).

## 3. Pre-launch audit (read-only)

### `vercel.json` (repo root)

| Finding | Impact |
|---------|--------|
| `"rewrites": [{ "source": "/(.*)", "destination": "/seham-studio/$1" }]` | **Production still serves static `seham-studio/`**, not Next `backend/`. |
| Host redirect `sehamlatino.co` → `www` | OK to keep. |
| Cache headers for css/js/assets | Apply to Next `public/` after cutover. |

**Vercel is not ready for Next cutover** until rewrites point at the Payload/Next deployment (and `rootDirectory` / monorepo settings target `backend`).

### `next.config.ts`

- Payload `withPayload`, security headers when `APP_ENV` production/staging, standalone when `NEXT_OUTPUT_STANDALONE=true`.
- No studio rewrites (studio = App Router routes + `public/`).

### `package.json` (`backend`)

- `studio:sync-public`, `studio:extract`, phase/remaining/prelaunch Playwright scripts.
- Build/typecheck scripts standard.

### Public assets

- Synced: `css`, `js`, `vendor`, `img`, `assets` → `backend/public/` via `studio:sync-public` (CI/deploy should run before release).

### Route conflicts

- Studio marketing: parallel `(studio-rtl)` + `(studio-ltr)/en` route handlers — **no overlap** with `/api`, `/admin`, `/os`.
- **Middleware** only rewrites unknown `*.html` to `/404.html`; allowlist matches migrated map.

### Payload Admin & Academy OS

- `/admin`, `/os/login` — **200** / reachable (prelaunch smoke).

### SEO / Sitemap / Robots

- Per-page `robots`, `canonical`, `hreflang` remain **in served HTML** from `seham-studio` sources (indexable marketing pages unchanged).
- **No** repo-level `sitemap.xml` / `robots.txt` for the static era; post-cutover may need Next `robots.ts` / `sitemap.ts` if product requires (out of scope; no change made).

## 4. Tests

| Check | Result |
|-------|--------|
| `npm run typecheck` | pass |
| `npm run build` | pass (middleware/proxy warning only) |
| `npm run test:studio-prelaunch` | **45 / 45** pass |

Includes: membership redirects, `/404.html` 404 + SHA, unknown `.html` 404, **40** migrated URL smoke **200**, platform/API.

```powershell
cd backend
$env:STUDIO_VISUAL_PORT="3070"
npm run test:studio-prelaunch
```

---

## Answers to closure questions

### 1. هل انتهت جميع الواجهات؟

**نعم** — كل مسارات `URL_ROUTE_MAP.json` (phase0) منقولة على Next:

- Marketing + home + auth (Phases 1–6)
- Library / lesson / checkout / gifts (remaining batch)
- **membership** (redirect) + **404** (verbatim + unknown `.html`)

`seham-studio/**` لم يُحذف؛ يُقرأ كمصدر بايتات.

### 2. هل إعداد Vercel جاهز للتحويل؟

**لا بعد.** `vercel.json` الحالي يوجّه كل الطلبات إلى مجلد `seham-studio` الثابت. يلزم تحديث الـ rewrites/build root للإشارة إلى تطبيق `backend` (Next) دون تنفيذ deploy في هذه المهمة.

### 3. الخطوات المتبقية قبل الإطلاق

1. تحديث **Vercel** (أو منصة الاستضافة): مشروع Next من `backend`، إزالة/استبدال rewrite إلى `seham-studio`.
2. **Deploy** staging → تحقق Hyp return URL، Google OAuth origins، cookies على الدومين الحقيقي.
3. تشغيل **`studio:sync-public`** في pipeline البناء.
4. اختبار يدوي/Staging: جلسة طالب، Bunny playback، Hyp hosted checkout (بدون إنتاج غير مقصود).
5. اختياري: `robots.txt` / sitemap للنسخة الجديدة؛ EN 404 policy إن طُلب.

### 4. مخاطر / اختبارات لم تُنفَّذ

| Item | Notes |
|------|--------|
| Hyp live payment redirect | لم يُنفَّذ دفع حقيقي |
| Bunny signed playback | يتطلب entitlement + جلسة |
| Resend / emails | لم يُرسل |
| EN generic 404 | غير موجود في المصدر؛ مسارات غير `.html` = Next default 404 |
| Full visual regression 41×4 | مغطى في phases؛ لم يُعاد كاملها في prelaunch (smoke HTTP فقط) |
| `membership=open` modal UX | redirect فقط؛ لم يُختبر فتح المودال بصرياً في prelaunch |
| Next **middleware → proxy** codemod | تحذير build فقط |

---

**Pre-launch code closure: complete.** Deploy و production env **لم يُلمَسا**.