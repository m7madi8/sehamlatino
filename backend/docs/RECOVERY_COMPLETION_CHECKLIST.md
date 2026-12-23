# Website recovery — completion checklist

- [ ] `npm run studio:sync-public` + `npm run studio:sync-verify` pass
- [ ] `npm run studio:no-json-home` pass
- [ ] `npm run studio:alignment-verify` pass (production `next start`)
- [ ] `npm run test:studio-prelaunch` pass
- [ ] `npm run test:studio-recovery` pass
- [ ] No `data-lenis-react` on marketing home
- [ ] Hero lede/CTA visible after load (AR + EN)
- [ ] Reduced motion shows all hero copy
- [ ] Lighthouse recorded on production build (see `docs/perf-baselines/README.md`)
- [ ] Academy API smoke (`/api/academy/v1/courses`) unchanged