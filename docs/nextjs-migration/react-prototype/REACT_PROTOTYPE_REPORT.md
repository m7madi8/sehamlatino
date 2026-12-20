# React migration — prototype report (privacy)

**Date:** 2026-12-12  
**Scope:** Shared chrome + `privacy.html` (AR/EN). No other pages. No backend/API/DB changes.

## Neon (dev database)

- Local `.env` uses `APP_ENV=development` and a **Neon** host (`*.neon.tech`), not Docker Postgres.
- **Action for the team:** confirm this Neon branch is a **dev** branch, not production, before destructive ops.

## Proposed architecture

```
src/studio-react/
  locale/chrome-copy.ts      # AR/EN strings + nav/footer link labels
  components/
    StudioMarketingChrome.tsx  # skip + progress + header + menu + footer wrapper
    StudioSiteHeader.tsx
    StudioSilkMenu.tsx
    StudioSiteFooter.tsx
    StudioIcons.tsx             # CTA arrow, library icon, menu icon
    StudioThinHeadAssets.tsx    # (reserved) thin CSS/JS stack for future App Router pages
    StudioBodyClass.tsx         # (reserved) body.page-* for App Router
    StudioJsonLd.tsx
  pages/
    PrivacyPageAr.tsx / PrivacyPageEn.tsx   # page-specific main content
  seo/parse-seo-raw.ts          # generateMetadata helper (App Router path later)
  render-studio-react-document.ts  # renderToStaticMarkup → full HTML string

app/(studio-*)/…/privacy.html/route.ts
  GET → renderStudioReactDocument({ …, children: <PrivacyPage*> })
```

**Rendering strategy (prototype):** React Server markup via `renderToStaticMarkup`, returned as a **plain HTML Response** from the existing `.html` route handler (no App Router `page.tsx`). This avoids Next.js client/runtime injection and keeps parity with the legacy HTML pipeline.

**JS / motion (unchanged):** `studio.js` still handles `#sl-menu`, read-progress, Lenis/GSAP profiles, membership modal lazy-load, and academy pages (not used on privacy). React does not reimplement these in the prototype.

**Future App Router pages:** Use group layouts `(studio-rtl)` / `(studio-ltr)`, `generateMetadata` + `parse-seo-raw.ts`, and native `<script defer>` (not `next/script`) until hydration strategy is decided.

## Shared components created

| Component | Role |
|-----------|------|
| `StudioMarketingChrome` | Skip link, read-progress, header, silk menu, footer |
| `StudioSiteHeader` | Brand, language toggle, library, CTA, menu trigger |
| `StudioSilkMenu` | `<dialog id="sl-menu">` + nav + CTA + social |
| `StudioSiteFooter` | `sl-footer` columns + legal |
| `StudioIcons` | Shared SVG markers |

Copy: `locale/chrome-copy.ts` (`STUDIO_CHROME` for `ar` | `en`).

## Page converted

| URL | Source |
|-----|--------|
| `/privacy.html` | `PrivacyPageAr` + `privacy.ar.json` (SEO/head via `renderStudioReactDocument`) |
| `/en/privacy.html` | `PrivacyPageEn` + `privacy.en.json` |

**HTML mirror:** `privacy.html` routes no longer read `studio-html-mirror` or raw `seham-studio` files at runtime.

## Visual / pixel tests

**Command:** `npm run test:studio-react-prototype`  
**Baseline:** Phase 0 PNGs under `docs/nextjs-migration/phase0/screenshots/{ar,en}/privacy/`  
**Viewports:** 375, 768, 1280, 1440 (threshold ≤ 250 diff pixels, same as phase 4).

| Locale | 375 | 768 | 1280 | 1440 | SEO title | Canonical |
|--------|-----|-----|------|------|-----------|-----------|
| **AR** | 319 | 305 | 297 | **254** | OK | OK |
| **EN** | 1376 | 1340 | 721 | 710 | OK | OK |

**Result:** **Prototype does not pass** the 250px gate yet. Arabic is **close** (~4% over at 1440px). English shows **larger drift**, especially mobile.

**SEO:** Title and canonical checks **pass** for both locales in Playwright.

## Issues before scaling

1. **React 19 SSR** inserts `<link rel="preload">` for `<img>`; stripped in `render-studio-react-document.ts` to match legacy HTML.
2. **Next.js App Router `page.tsx`** injects `_next/static` chunks and `next-size-adjust` — **not suitable** for pixel-locked marketing pages; prototype uses route handler + static markup instead.
3. **`render-dom/server` import** blocked by Turbopack when imported statically; solved with `createRequire('react-dom/server')` at runtime.
4. **EN `reveal-line` + `js-motion`:** EN privacy uses motion classes; Phase 0 baselines may not match the same motion/visibility state as the React route under Playwright timing.
5. **Markup parity:** Hand-authored JSX vs `privacy.*.json` / `seham-studio/*.html` differs in whitespace; `compare-privacy-html.mts` shows legacy `renderStudioDocument` ≠ React output (head normalization + body serialization).
6. **Do not migrate further pages** until AR ≤ 250px at all breakpoints and EN drift is explained (re-baseline vs fix markup/motion).

## Tooling added

- `npm run test:studio-react-prototype`
- `scripts/compare-privacy-html.mts` — string compare React vs `seham-studio` / legacy JSON render