# Motion architecture (Seham Latino)

## Profiles

| Profile | Activation | Stack |
|---------|------------|--------|
| `motion-native` | Default on home (`index.html` bootstrap) | `hero-cinema.js`, `*-motion.js`, `home-scroll-depth.js`, `studio.js` IO/CSS |
| `?motion=legacy` / `gsap` | QA | `seham-motion.js` (not loaded on current home) |
| `?motion=lenis` | QA desktop | `studio.js` vendor Lenis loader |
| `prefers-reduced-motion` | OS | Each script `failOpen()` + CSS RM blocks |

## Home section owners

| Section | Script | Notes |
|---------|--------|--------|
| Preloader | `preloader.js` | Fires `seham:preload-done` |
| Hero | `hero-cinema.js` | GSAP + ST scrub; no CSS `heroCinemaCopy` on `motion-native` |
| Philosophy | `philosophy-motion.js` | ST once |
| Academy | `studio.js` | IO + `.home-arrive`; **not** `academy-motion.js` |
| Freedom | `freedom-motion.js` | Carousel + depth parallax (desktop only) |
| About | `about-portrait.js` | IO |
| Online | `home-online.js` | IO |
| In-person | `sip-studio-slides.js` | Timer |
| Couples | `couple-motion.js` | GSAP entrance |
| SLC | `slc-motion.js` | GSAP + depth (desktop) |
| Gift | `gift-experience.js` | IO |
| Footer | `studio.js` | IO `.sl-footer__main` |

## Scroll

- Default: **native** `window` scroll; ScrollTrigger uses native scroll position.
- Optional Lenis: **`?motion=lenis`** / `?motion=legacy` on static HTML — `studio.js` vendor loader (QA).
- **Next.js marketing shell:** `SmoothScroll` (`ReactLenis` root) when `data-lenis-react="1"` on `<html>`; `studio.js` skips vendor Lenis in that case (single instance).
- `window.__sehamScheduleStRefresh()` debounces `ScrollTrigger.refresh()` (resize).

## Next.js marketing (App Router)

- **Desktop smooth scroll:** `SmoothScroll` in `studio-marketing-shell.tsx` (lerp 0.1, `syncTouch: false`); mobile / RM use native scroll.
- **Section reveal:** static pages load fades via `studio.js` → `loadSectionReveal()` (injects CSS/JS once if missing). On Next, `injectPublicMotionAssets()` in `load-studio-home-page.ts` adds the same `/css/section-reveal.css` and `/js/section-reveal.js` tags in `<head>` so `studio.js` does not inject a second copy. `SectionReveal.tsx` re-boots fades after client navigations without duplicating script tags.
- Alignment verify (`studio:alignment-verify`) treats section-reveal paths as allowed Next-only extras; body markup must match `seham-studio/`; disk asset hashes use `studio:sync-verify`.

## Other pages

- Course: `course-motion.js`
- Programs / coaching: `program-motion.js`
- Checkout: `checkout-immersive-motion.js`
- About story: `story-motion.js`