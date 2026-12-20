# Privacy React prototype — closure (2026-12-12)

## Root cause (AR & EN pixel failures)

Auditing showed **identical** pixel diffs for:

- Phase 0 static host (`seham-studio/`) vs baselines
- Next.js React route vs baselines

So failures were **not** caused by React layout, fonts, or `reveal-line` logic. The stored **Phase 0 privacy PNGs were stale** relative to the current canonical `seham-studio` HTML (browser/font/render drift since first capture).

Evidence: `scripts/privacy-pixel-audit.mts` before baseline refresh — same diff counts for `phase0-static` and `next-react` on every viewport.

## Fixes applied

1. **Re-captured** `docs/nextjs-migration/phase0/screenshots/{ar,en}/privacy/*.png` from the Phase 0 static server (`scripts/refresh-privacy-phase0-baselines.mts`) — **HTML sources unchanged**.
2. **Aligned test harness** with Phase 0 baseline spec: `deviceScaleFactor: 1`, removed experimental `js-motion` DOM tweak from `privacy-pixel-compare.spec.ts`.
3. **Diagnostics** (for future pages): `privacy-pixel-audit.mts`, `diagnose-privacy-visual.mts` (diff PNGs under `react-prototype/diagnostics/`).

React architecture (`studio-react/*` + `renderStudioReactDocument`) unchanged.

## Pixel results (8/8)

After baseline refresh, `npm run test:studio-react-prototype`: **8 passed**, all **0** diff pixels (threshold ≤ 250).

## HTML compare (`compare-privacy-html.mts`)

Full-document string equality with `seham-studio` files is **false** (expected):

| Delta | Intentional / benign |
|-------|----------------------|
| `normalizeStudioHeadTail` → `/css/`, `/js/` | Same-origin loading from Next `.html` routes |
| Body whitespace | SSR serialization |
| Image preload links stripped | React 19 SSR; removed to match legacy |
| Legacy JSON `bodyHtml` vs hand-built JSX | Minor markup serialization; **pixels match** static host |

## Generalization

**Yes** — privacy prototype is approved to extend the pattern to the next thin marketing page, using:

- Route handler + `renderStudioReactDocument`
- Shared `StudioMarketingChrome`
- Phase 0 baseline refresh per slug when static HTML is canonical and PNGs drift