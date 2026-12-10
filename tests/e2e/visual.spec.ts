import { test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

/**
 * Captures the page at every target width, in both languages and themes, and
 * every widget size and layout. Run with `npm run screenshots`; review the
 * images in SCREENSHOT_DIR (default: test-results/screenshots).
 */
const DIR = process.env.SCREENSHOT_DIR || "test-results/screenshots";
const WIDTHS = [375, 390, 430, 768, 1024, 1440];
const COURSES = ["COE292", "SWE363", "ICS343", "MATH208", "ICS321"];

async function seed(page: Page, data: Record<string, unknown>) {
  await page.addInitScript((d) => localStorage.setItem("myexams:prefs", JSON.stringify({ v: 1, data: d })), {
    term: "202610",
    courses: COURSES,
    ...data,
  });
}

test.beforeAll(async () => {
  await mkdir(DIR, { recursive: true });
});

for (const width of WIDTHS)
  for (const lang of ["ar", "en"] as const)
    for (const theme of ["light", "dark"] as const) {
      test(`page ${width} ${lang} ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
        await seed(page, { siteLang: lang, siteTheme: theme, widget: { v: 1, lang } });
        await page.goto("/");
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${DIR}/page-${width}-${lang}-${theme}.png`, fullPage: width >= 768 });
      });
    }

for (const size of ["small", "medium", "large"] as const)
  for (const layout of ["finals", "countdown", "list", "timeline"] as const)
    for (const lang of ["ar", "en"] as const)
      for (const theme of ["light", "dark"] as const) {
        // The finals design is always dark, so one theme is enough.
        if (layout === "finals" && theme === "dark") continue;
        test(`widget ${size} ${layout} ${lang} ${theme}`, async ({ page }) => {
          await page.setViewportSize({ width: 1280, height: 900 });
          await seed(page, { siteLang: lang, previewSize: size, widget: { v: 1, lang, layout, theme } });
          await page.goto("/");
          await page.waitForTimeout(300);
          await page.locator("aside [role=img]").screenshot({ path: `${DIR}/widget-${size}-${layout}-${lang}-${theme}.png` });
        });
      }
