import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const STORAGE_KEY = "myexams:prefs";

async function addCourse(page: Page, query: string, code: string) {
  const search = page.getByRole("combobox", { name: /ابحث|Search/ });
  await search.fill(query);
  await page.getByRole("option", { name: new RegExp(code) }).first().click();
  await expect(page.getByRole("listitem").filter({ hasText: code }).first()).toBeVisible();
}

function preview(page: Page) {
  // Only the preview for the current screen size is visible.
  return page.locator("[role=img][aria-label]").filter({ visible: true }).first();
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
});

test("opens in Arabic with the official source, status and disclaimer", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("اختباراتك، بنظرة واحدة.");
  await expect(page.getByText("720 مادة في الجدول")).toBeVisible();
  const official = page.getByRole("link", { name: "الجدول الرسمي" }).first();
  await expect(official).toHaveAttribute("href", "https://registrar.kfupm.edu.sa/exams-grades/final-exam-schedule/");
  await expect(page.getByText("وليست تابعة لجامعة الملك فهد للبترول والمعادن")).toBeVisible();
  // Without courses there is nothing to copy yet.
  await expect(page.getByRole("button", { name: "انسخ الكود" }).first()).toBeDisabled();
});

test("search, select, customize, preview and keep choices after reload", async ({ page }) => {
  await page.goto("/");
  await addCourse(page, "swe363", "SWE 363");
  await addCourse(page, "ICS 321", "ICS 321");
  await expect(page.getByText("اختباراتك").first()).toBeVisible();
  await expect(preview(page)).toHaveAttribute("aria-label", /SWE 363/);

  // Switch the widget to the list layout and English.
  await page.getByText("قائمة", { exact: true }).click();
  await page.getByRole("radio", { name: "English" }).check({ force: true });
  await expect(preview(page)).toHaveAttribute("aria-label", /Dec 17/);

  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: "SWE 363" }).first()).toBeVisible();
  await expect(page.getByRole("radio", { name: "قائمة" })).toBeChecked();
  const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), STORAGE_KEY);
  expect(stored.v).toBe(1);
  expect(stored.data.courses).toEqual(["SWE363", "ICS321"]);
  expect(stored.data.widget.lang).toBe("en");
  // Nothing identifying is stored.
  expect(Object.keys(stored.data).sort()).toEqual(["courses", "previewSize", "rooms", "siteLang", "siteTheme", "term", "widget"]);
});

test("copies and downloads a script that embeds only the selected exams", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "clipboard permissions are Chromium-only");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await addCourse(page, "COE 292", "COE 292");
  await page.getByRole("button", { name: "انسخ الكود" }).filter({ visible: true }).first().click();
  await expect(page.getByText("تم نسخ الكود").first()).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('"COE292"');
  expect(copied).not.toContain('"SWE363"');
  expect(copied).toContain("await main(");
  expect(copied).toContain("/api/exams/202610");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /تنزيل ملف/ }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("MyExams.js");
  const body = await readFile((await download.path())!, "utf8");
  expect(body).toContain('"COE292"');
  expect(body).toContain("await main(");
  expect(Math.abs(body.length - copied.length)).toBeLessThan(10);
});

test("exports selected exams to a calendar file", async ({ page }) => {
  await page.goto("/");
  await addCourse(page, "MATH 208", "MATH 208");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "أضف اختباراتي إلى التقويم" }).click()]);
  expect(download.suggestedFilename()).toBe("myexams-261.ics");
  const ics = await readFile((await download.path())!, "utf8");
  expect(ics).toContain("BEGIN:VCALENDAR");
  expect(ics).toContain("SUMMARY:MATH 208 Final Exam");
  expect(ics).toContain("DTSTART:20261224T050000Z");
});

test("switches to English and back, and the choice persists", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your exams, at a glance.");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your exams, at a glance.");
  await page.getByRole("button", { name: "التبديل إلى العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("dark theme applies and persists", async ({ page }) => {
  await page.goto("/");
  const radio = page.getByRole("radiogroup", { name: "مظهر الموقع" }).getByRole("radio", { name: "داكن" });
  if (await radio.isVisible()) {
    await radio.click();
  } else {
    // Phones get one button that cycles Auto, Light, Dark.
    await page.getByRole("button", { name: "مظهر الموقع: تلقائي" }).click();
    await page.getByRole("button", { name: "مظهر الموقع: فاتح" }).click();
    await expect(page.getByRole("button", { name: "مظهر الموقع: داكن" })).toBeVisible();
  }
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("reset needs a second tap and clears courses and design", async ({ page }) => {
  await page.goto("/");
  await addCourse(page, "ICS 343", "ICS 343");
  await page.getByText("جدول زمني", { exact: true }).click();
  const reset = page.getByRole("button", { name: "مسح كل اختياراتي" });
  await reset.click();
  await page.getByRole("button", { name: "اضغط مرة أخرى للتأكيد" }).click();
  await expect(page.getByText("تمت إعادة كل شيء للوضع الافتراضي.")).toBeVisible();
  await expect(page.getByText("لم تختر أي مادة بعد")).toBeVisible();
  await expect(page.getByRole("radio", { name: "الفاينل" })).toBeChecked();
});

test("a shared link (the widget's tap target) selects its courses", async ({ page }) => {
  await page.goto("/#ICS321-SWE363-NOPE999");
  await expect(page.getByRole("listitem").filter({ hasText: "ICS 321" }).first()).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "SWE 363" }).first()).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test("shows clash and same-day warnings", async ({ page }) => {
  await page.goto("/#MATH208-ICS321");
  await expect(page.getByText(/في اليوم نفسه/)).toBeVisible();
});

test("the exam API serves validated JSON for allowlisted terms only", async ({ request }) => {
  const res = await request.get("/api/exams/202610");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("s-maxage=3600");
  const data = await res.json();
  expect(data.v).toBe(1);
  expect(data.term).toBe("202610");
  expect(data.exams).toHaveLength(720);
  expect(data.exams.find((e: string[]) => e[0] === "SWE363")).toEqual([
    "SWE363",
    "SWE 363",
    "Web Engineering & Development",
    "2026-12-17",
    "19:00",
    expect.any(String),
  ]);
  expect((await request.get("/api/exams/202520")).status()).toBe(404);
  expect((await request.get("/api/exams/..%2F..%2Fetc")).status()).toBe(404);
});

test("security headers are set", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("no horizontal scrolling and no accessibility violations", async ({ page }) => {
  await page.goto("/");
  await addCourse(page, "SWE 363", "SWE 363");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
});

test("the about page explains the tool and links back to the designer", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "عن الموقع" }).first().click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("عن اختباراتي");
  await expect(page.getByText("وليست تابعة لجامعة الملك فهد للبترول والمعادن").first()).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
  await page.getByRole("link", { name: "صمّم الودجت الخاص بك" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("اختباراتك، بنظرة واحدة.");
});

test("the feedback form checks the message and confirms sending", async ({ page }) => {
  let sent: Record<string, unknown> | undefined;
  // Never reach Discord from tests: answer for the server.
  await page.route("**/api/feedback", async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ status: 200, json: { ok: true } });
  });
  await page.goto("/");
  await page.getByRole("link", { name: "ملاحظات واقتراحات" }).click();
  await expect(page).toHaveURL(/\/feedback$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("شاركني رأيك");
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);

  await page.getByText("مشكلة أو خطأ").click();
  await page.getByLabel("رسالتك").fill("قصير");
  await page.getByRole("button", { name: "إرسال", exact: true }).click();
  await expect(page.getByText("اكتب 10 أحرف على الأقل.")).toBeVisible();
  expect(sent).toBeUndefined();

  await page.getByLabel("رسالتك").fill("موعد اختبار ICS 321 يظهر بشكل خاطئ في الودجت");
  await page.getByLabel("طريقة للرد عليك (اختياري)").fill("@student");
  await page.getByRole("button", { name: "إرسال", exact: true }).click();
  await expect(page.getByRole("heading", { name: "شكرًا لك! وصلتني رسالتك." })).toBeVisible();
  expect(sent).toMatchObject({ kind: "problem", contact: "@student", lang: "ar", website: "" });
  expect(sent?.elapsed).toEqual(expect.any(Number));
});

test("the feedback API only accepts posts from the site itself", async ({ request }) => {
  const data = { kind: "idea", message: "A message from another site", lang: "en", website: "", elapsed: 9000 };
  expect((await request.post("/api/feedback", { data, headers: { origin: "https://evil.example" } })).status()).toBe(403);
  expect((await request.get("/api/feedback")).status()).toBe(405);
});
