# Videos React — closure (2026-12-12)

## Scope

- `/videos.html` (AR)
- `/en/videos.html` (EN)

## Page-specific behaviour (not shared with Privacy)

| Topic | AR | EN |
|-------|----|----|
| Intro | `intro wrap` + inner `<div>` | `intro wrap reveal-line` — **no** wrapper div |
| Grid | `video-grid` | `video-grid reveal-media` |
| Content | Instagram teaser grid (2 `video-link` cards, lazy images) | Same links; different alt text and labels |
| Playback | External only — links open Instagram (`target="_blank"`) | Same |
| JS | `studio.js`: menu, read-progress, `js-motion` + IO for EN reveals | Same |

No embedded players or page-specific JS beyond global `studio.js` / `studio.css`.

## Baseline audit

Before trusting PNGs, run:

```bash
PHASE0_STATIC_URL=http://127.0.0.1:3333 REACT_URL=http://127.0.0.1:<next-port> \
  npx tsx scripts/audit-studio-page-pixel.mts --slug=videos --path-ar=/videos.html --path-en=/en/videos.html
```

**Important:** `PHASE0_STATIC_URL` must be the Phase 0 static host (`:3333`), not a Next dev/prod port. A mis-set env produced 404 baselines and false height mismatches.

After baselines from canonical static + fresh Next build:

| Locale | 375 | 768 | 1280 | 1440 |
|--------|-----|-----|------|------|
| ar | 0 | 0 | 0 | 0 |
| en | 0 | 0 | 0 | 0 |

(static vs baseline = react vs baseline)

## Tests

`npm run test:studio-react-prototype` → **26/26** (privacy 8 + accessibility 8 + videos 10 including 2 interaction specs).

Interaction checks per locale: 2× `video-link` → Instagram, menu dialog opens, `p.notice` visible.

HTML string compare (`compare-videos-html.mts`): inexact (same head/SSR deltas as other migrated pages).