# Accessibility React — closure (2026-12-12)

## Scope

- `/accessibility.html` (AR, RTL)
- `/en/accessibility.html` (EN, LTR)
- Pattern identical to closed Privacy prototype (route handlers + `renderStudioReactDocument` + `StudioMarketingChrome`).

## Accessibility-only markup (vs Privacy)

| Locale | Structure |
|--------|-----------|
| AR | `intro` inside `<main class="inner-content">`; CTA `mailto:` + `button outline` to studio mission anchor |
| EN | `intro wrap reveal-line` **outside** `<main class="inner-content legal-quiet">`; primary `btn` → `contact.html`, secondary `text-link` |

## Phase 0 baseline audit (before refresh)

`scripts/audit-studio-page-pixel.mts --slug=accessibility`:

| Locale | Viewport | static vs baseline | react vs baseline | Verdict |
|--------|----------|-------------------|-------------------|---------|
| ar | 375–1440 | 434–499 | same as static | **stale baseline** |
| en | 375–1440 | 676–1417 | same as static | **stale baseline** |

Static host and Next React differed **identically** from old PNGs → baselines re-captured from `:3333` (`SLUG=accessibility` on `refresh-privacy-phase0-baselines.mts`). `seham-studio` HTML untouched.

## Pixel results (post-refresh)

Audit (static / React vs new baselines): AR **0** on all widths; EN **0** except isolated **41px** @ 375 on an older `:3082` process (≤250).

Playwright: `npm run test:studio-react-prototype` → **16/16 passed** (8 accessibility + 8 privacy), threshold ≤250.

## HTML compare

`scripts/compare-accessibility-html.mts`: full string match **false** (same benign deltas as privacy — head URLs, SSR whitespace, preload stripping). Visual parity confirmed via static vs React audit.

## Commands

```bash
npx tsx scripts/compare-accessibility-html.mts
npx tsx scripts/audit-studio-page-pixel.mts --slug=accessibility --path-ar=/accessibility.html --path-en=/en/accessibility.html
npm run test:studio-react-prototype
npm run test:studio-react-accessibility   # accessibility-only
```