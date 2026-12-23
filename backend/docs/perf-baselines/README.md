# Performance baselines

Reproducible measurements for Seham recovery work. **Do not use `next dev` Lighthouse as the final benchmark.**

## Scroll rAF (production)

```bash
cd backend
npm run build
npx next start -p 3070
# Reference static (seham-studio), e.g. npm run studio:phase0-static on another port:
REF_URL=http://127.0.0.1:4617/ NEXT_URL=http://127.0.0.1:3070/ npx tsx scripts/perf-scroll-baseline.mts
```

Output: timestamped `scroll-raf-*.json` in this folder.

## Lighthouse (production)

```bash
npm run build && npx next start -p 3070
npx lighthouse http://127.0.0.1:3070/ --preset=desktop --only-categories=performance --output=json --output-path=docs/perf-baselines/lh-ar-desktop.json
npx lighthouse http://127.0.0.1:3070/en --preset=desktop --only-categories=performance --output=json --output-path=docs/perf-baselines/lh-en-desktop.json
npx lighthouse http://127.0.0.1:3070/ --screenEmulation.mobile --only-categories=performance --output=json --output-path=docs/perf-baselines/lh-ar-mobile.json
```

## Prelaunch gate

```bash
npx playwright test --config=playwright.studio-prelaunch.config.ts
```