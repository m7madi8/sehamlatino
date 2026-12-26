/**
 * AR/EN homepage full-page screenshots after motion settles.
 */
import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const base = (process.argv[2] ?? "http://localhost:8765").replace(/\/$/, "");
const outDir = path.resolve(process.argv[3] ?? path.join(process.cwd(), "..", "docs", "homepage-balance"));
const tag = process.argv[4] ?? "capture";

const widths = [
  { w: 390, h: 844, name: "390" },
  { w: 768, h: 1024, name: "768" },
  { w: 1280, h: 900, name: "1280" },
] as const;

async function settle(page: import("playwright-core").Page) {
  await page.evaluate(() => {
    const html = document.documentElement;
    html.classList.remove("is-preloading", "freedom-motion-pending", "freedom-motion-active");
    html.classList.add("freedom-motion-settled");
    const freedom = document.querySelector(".freedom[data-freedom-portrait]");
    freedom?.classList.add("is-portrait-in");
    freedom?.querySelector(".freedom-inner")?.classList.add("is-visible");
  });
  await page.locator(".freedom[data-freedom-portrait]").scrollIntoViewIfNeeded().catch(() => {});
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await page.waitForTimeout(600);
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();

  for (const vp of widths) {
    await page.setViewportSize({ width: vp.w, height: vp.h });
    for (const lang of ["ar", "en"] as const) {
      const url = lang === "en" ? `${base}/en/index.html` : `${base}/index.html`;
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
      await settle(page);
      const portrait = await page.locator(".freedom-portrait-img").first();
      const visible = await portrait.evaluate((el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return {
          opacity: s.opacity,
          display: s.display,
          w: r.width,
          h: r.height,
        };
      }).catch(() => null);
      console.log(`${lang} ${vp.name} portrait`, visible);
      await page.screenshot({
        path: path.join(outDir, `${tag}-${lang}-home-full-${vp.name}.png`),
        fullPage: true,
      });
    }
  }

  await browser.close();
  console.log(`Saved to ${outDir} (${tag})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});