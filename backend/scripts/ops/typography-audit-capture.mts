/**
 * One-off: capture AR/EN section screenshots at phone/tablet/desktop widths.
 * Usage: npx tsx scripts/ops/typography-audit-capture.mts [baseUrl] [outDir]
 */
import { chromium, type Page } from "playwright-core";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const baseUrl = (process.argv[2] ?? "http://localhost:8765").replace(/\/$/, "");
const outRoot = path.resolve(
  process.argv[3] ?? path.join(process.cwd(), "..", "docs", "typography-audit", "after"),
);

const viewports = [
  { w: 390, h: 844, tag: "390" },
  { w: 768, h: 1024, tag: "768" },
  { w: 1280, h: 900, tag: "1280" },
] as const;

const pairs: { slug: string; scroll?: string; label: string }[] = [
  { slug: "index.html", scroll: ".seham-first-step", label: "home-philosophy" },
  { slug: "index.html", scroll: ".academy-display", label: "home-academy" },
  { slug: "index.html", scroll: ".freedom[data-freedom-portrait]", label: "home-freedom" },
  { slug: "classes.html", scroll: ".lsp-hero", label: "classes-hero" },
  { slug: "coaching.html", scroll: ".coach-hero", label: "coaching-hero" },
  { slug: "classes-couples.html", scroll: ".couples-hero", label: "couples-hero" },
  { slug: "gift.html", scroll: ".gift-editorial", label: "gift-hero" },
  { slug: "online-course.html", scroll: ".course-hero", label: "course-hero" },
  { slug: "courses.html", scroll: "main h1", label: "courses-hero" },
  { slug: "register.html", scroll: "main h1", label: "register-hero" },
  { slug: "checkout.html", scroll: ".checkout-heading", label: "checkout-hero" },
];

async function snap(page: Page, url: string, selector: string | undefined, file: string) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(600);
  if (selector) {
    const el = page.locator(selector).first();
    if ((await el.count()) > 0) {
      await el.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      await el.screenshot({ path: file });
      return;
    }
  }
  await page.screenshot({ path: file, fullPage: false });
}

async function main() {
  await mkdir(outRoot, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.w, height: vp.h });
    for (const pair of pairs) {
      for (const lang of ["ar", "en"] as const) {
        const prefix = lang === "en" ? "/en" : "";
        const url = `${baseUrl}${prefix}/${pair.slug}`;
        const name = `${lang}-${pair.label}-${vp.tag}.png`;
        await snap(page, url, pair.scroll, path.join(outRoot, name));
      }
    }
  }

  await browser.close();
  console.log(`Wrote screenshots to ${outRoot}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});