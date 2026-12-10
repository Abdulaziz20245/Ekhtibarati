import { describe, expect, it } from "vitest";
import {
  buildView, calendarDaysUntil, contentHeight, finalsBig, estimateHeight, contrast, countdownFor, DEFAULT_SETTINGS, examStatus, formatDate,
  formatTime, nextRefreshMs, parseLocation, pickExams, resolvePalette, riyadhDayIndex, riyadhToEpochMs,
  roomsFor, sanitizeSettings, toExam, validateDataset, type WidgetSettings, type WireExam,
} from "@/lib/widget/core";
import { riyadh, termDataset } from "./fixtures";

// The classic layouts' tests were written against these defaults; the finals design has its own tests.
const S = (over: Partial<WidgetSettings> = {}) =>
  sanitizeSettings({ ...DEFAULT_SETTINGS, layout: "countdown", showTitle: false, ...over });

describe("time in Asia/Riyadh", () => {
  it("converts wall-clock times without Date parsing", () => {
    expect(new Date(riyadhToEpochMs("2026-12-24", "19:00")).toISOString()).toBe("2026-12-24T16:00:00.000Z");
    expect(new Date(riyadhToEpochMs("2026-12-13", "08:00")).toISOString()).toBe("2026-12-13T05:00:00.000Z");
    expect(riyadhToEpochMs("2026-02-30", "08:00")).toBeNaN();
    expect(riyadhToEpochMs("2026-12-24", "25:00")).toBeNaN();
  });

  it("counts calendar days in Riyadh, regardless of the device time zone", () => {
    const exam = riyadhToEpochMs("2026-12-17", "08:00");
    expect(calendarDaysUntil(exam, riyadh("2026-12-16T23:59:00"))).toBe(1);
    expect(calendarDaysUntil(exam, riyadh("2026-12-17T00:00:00"))).toBe(0);
    // 21:30 UTC on Dec 16 is already Dec 17 in Riyadh.
    expect(calendarDaysUntil(exam, Date.parse("2026-12-16T21:30:00Z"))).toBe(0);
    expect(riyadhDayIndex(Date.parse("2026-12-16T20:59:59Z"))).toBe(riyadhDayIndex(Date.parse("2026-12-16T00:00:00Z")));
  });

  it("derives exam status from the actual timestamps", () => {
    const start = riyadhToEpochMs("2026-12-17", "19:00");
    expect(examStatus(start, riyadh("2026-12-14T10:00:00"))).toBe("upcoming");
    expect(examStatus(start, riyadh("2026-12-16T23:00:00"))).toBe("tomorrow");
    expect(examStatus(start, riyadh("2026-12-17T09:00:00"))).toBe("today");
    expect(examStatus(start, riyadh("2026-12-17T19:30:00"))).toBe("started");
    expect(examStatus(start, riyadh("2026-12-17T22:00:00"))).toBe("done");
  });
});

describe("formatting", () => {
  const ms = riyadhToEpochMs("2026-12-24", "19:00");
  it("formats times in both clocks and languages", () => {
    expect(formatTime(ms, "12h", "en")).toBe("7:00 PM");
    expect(formatTime(ms, "12h", "ar")).toBe("7:00 م");
    expect(formatTime(riyadhToEpochMs("2026-12-24", "08:00"), "12h", "ar")).toBe("8:00 ص");
    expect(formatTime(ms, "24h", "en")).toBe("19:00");
    expect(formatTime(riyadhToEpochMs("2026-12-24", "12:30"), "12h", "en")).toBe("12:30 PM");
  });
  it("formats dates", () => {
    expect(formatDate(ms, "both", "en")).toBe("Thu, Dec 24");
    expect(formatDate(ms, "both", "ar")).toBe("الخميس 24 ديسمبر");
    expect(formatDate(ms, "weekday", "ar")).toBe("الخميس");
    expect(formatDate(ms, "date", "en")).toBe("Dec 24");
  });
  it("uses correct Arabic number agreement for day counts", () => {
    const start = riyadhToEpochMs("2026-12-24", "19:00");
    const at = (d: string) => countdownFor(start, riyadh(d), "ar");
    expect(at("2026-12-22T10:00:00")).toEqual({ kind: "text", text: "بعد يومين" });
    expect(at("2026-12-19T10:00:00")).toEqual({ kind: "text", text: "بعد 5 أيام" });
    expect(at("2026-12-10T10:00:00")).toEqual({ kind: "text", text: "بعد 14 يومًا" });
    expect(at("2026-12-23T10:00:00")).toEqual({ kind: "text", text: "غدًا" });
    expect(at("2026-12-24T10:00:00")).toEqual({ kind: "timer", targetMs: start });
    expect(countdownFor(start, riyadh("2026-12-19T10:00:00"), "en")).toEqual({ kind: "text", text: "in 5 days" });
  });
});

describe("locations", () => {
  it("splits gender and section variants", () => {
    expect(parseLocation("54-021-3 (Male); 54-021-4 (Female)")).toEqual([
      { rooms: "54-021-3", kind: "male", value: "" },
      { rooms: "54-021-4", kind: "female", value: "" },
    ]);
    expect(parseLocation("24-120 (Sec: 01); 57-321 (Sec: 02, 03)")[1]).toEqual({
      rooms: "57-321", kind: "section", value: "02, 03",
    });
    expect(parseLocation("Bldg. 54")).toEqual([{ rooms: "Bldg. 54", kind: "other", value: "" }]);
    expect(parseLocation("")).toEqual([]);
  });
  it("shows the chosen room or all rooms", () => {
    const loc = "54-021-1 (Male); 54-021-2 (Female)";
    expect(roomsFor(loc, 1, "en")).toBe("54-021-2");
    expect(roomsFor(loc, -1, "en")).toBe("54-021-1 (Male); 54-021-2 (Female)");
    expect(roomsFor(loc, 9, "ar")).toBe("54-021-1 (طلاب)، 54-021-2 (طالبات)");
  });
});

describe("untrusted input", () => {
  it("rejects malformed datasets", () => {
    const good = termDataset();
    expect(validateDataset(good)?.exams).toHaveLength(720);
    expect(validateDataset(null)).toBeNull();
    expect(validateDataset("x")).toBeNull();
    expect(validateDataset({ ...good, v: 2 })).toBeNull();
    expect(validateDataset({ ...good, term: "../etc" })).toBeNull();
    expect(validateDataset({ ...good, exams: [["<script>", 1, 2, 3, 4, 5]] })).toBeNull();
    const mixed = validateDataset({ ...good, exams: [...good.exams.slice(0, 2), ["BAD", "x"], ["X1", "a", "b", "2026-13-01", "08:00", ""]] });
    expect(mixed?.exams).toHaveLength(2);
  });
  it("sanitizes settings and fixes unsupported combinations", () => {
    expect(sanitizeSettings({ layout: "spiral", accent: "red", maxItems: 99, heading: "  a   b  " })).toMatchObject({
      layout: "finals", accent: "#0E7A5A", maxItems: 8, heading: "a b",
    });
    expect(sanitizeSettings({ theme: "system", background: "gradient" }).background).toBe("tint");
    expect(sanitizeSettings({ theme: "dark", background: "gradient" }).background).toBe("gradient");
    expect(sanitizeSettings({ heading: "x".repeat(100) }).heading).toHaveLength(24);
  });
});

describe("palette contrast", () => {
  const accents = ["#0E7A5A", "#FFFF00", "#FFFFFF", "#000000", "#2563EB", "#C77A12", "#7FFFD4"];
  const backgrounds = ["plain", "tint", "gradient", "accent"] as const;
  for (const accent of accents)
    for (const background of backgrounds)
      for (const appearance of ["light", "dark"] as const)
        it(`keeps text readable: ${accent} ${background} ${appearance}`, () => {
          const p = resolvePalette(S({ accent, background, theme: appearance }), appearance);
          expect(contrast(p.text, p.bg)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(p.text, p.bg2)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(p.muted, p.bg)).toBeGreaterThanOrEqual(3);
          expect(contrast(p.accent, p.bg)).toBeGreaterThanOrEqual(3);
          expect(contrast(p.accent, p.bg2)).toBeGreaterThanOrEqual(3);
        });
});

describe("view model", () => {
  const data = termDataset();
  const ids = ["ICS321", "SWE363", "ICS343", "COE292", "MATH201", "SWE206"];
  const { exams } = pickExams(data.exams, data.exams, ids);
  const base = { exams, termLabel: "Term 261", updatedAt: data.fetchedAt };

  it("orders exams chronologically and highlights the next one", () => {
    const v = buildView({ ...base, settings: S({ layout: "list" }), family: "large", nowMs: riyadh("2026-12-10T12:00:00") });
    expect(v.rows.map((r) => r.code)).toEqual(["COE 292", "MATH 201", "SWE 363", "ICS 343", "SWE 206", "ICS 321"]);
    expect(v.rows[0].highlight).toBe(true);
    expect(v.rows.slice(1).every((r) => !r.highlight)).toBe(true);
  });

  it("hides finished exams unless asked, and never exceeds the size's capacity", () => {
    const now = riyadh("2026-12-18T12:00:00");
    const v = buildView({ ...base, settings: S({ layout: "list" }), family: "small", nowMs: now });
    expect(v.rows.map((r) => r.code)).toEqual(["ICS 343", "SWE 206"]);
    expect(v.moreCount).toBe(1);
    const all = buildView({ ...base, settings: S({ layout: "list", showCompleted: true }), family: "large", nowMs: now });
    expect(all.rows.some((r) => r.status === "done")).toBe(true);
    const big = pickExams(data.exams, data.exams, data.exams.slice(0, 12).map((e) => e[0])).exams;
    for (const family of ["small", "medium", "large"] as const)
      for (const layout of ["countdown", "list", "timeline"] as const)
        for (const density of ["comfortable", "compact"] as const)
          for (const lang of ["ar", "en"] as const)
            for (const extras of [false, true]) {
              const settings = S({
                layout,
                density,
                lang,
                showTitle: extras,
                showTerm: extras,
                showUpdated: extras,
              });
              const v2 = buildView({ ...base, exams: big, settings, family, nowMs: riyadh("2026-12-01T00:00:00"), stale: extras });
              const label = `${family}/${layout}/${density}/${lang}/${extras}`;
              // Every exam is either drawn or counted, and nothing overflows the widget.
              expect(v2.rows.length + (v2.hero ? 1 : 0) + v2.moreCount, label).toBe(12);
              expect(estimateHeight(v2), label).toBeLessThanOrEqual(contentHeight(family, density));
              // The next exam always appears, with its room in the countdown hero.
              if (layout === "countdown") {
                expect(v2.hero, label).toBeTruthy();
                // Extras (term, course names, a status line) may push the room out; by default it fits.
                if (!extras) expect(v2.hero?.location, label).toBeTruthy();
              }
              else expect(v2.rows.length, label).toBeGreaterThan(0);
            }
  });

  it("drops the weekday on narrow widgets when both date parts are requested", () => {
    const now = riyadh("2026-12-10T12:00:00");
    const small = buildView({ ...base, settings: S({ layout: "list", lang: "en" }), family: "small", nowMs: now });
    expect(small.rows[0].dateLabel).toBe("Dec 15");
    const large = buildView({ ...base, settings: S({ layout: "list", lang: "en" }), family: "large", nowMs: now });
    expect(large.rows[0].dateLabel).toBe("Tue, Dec 15");
  });

  it("puts the next exam in the countdown hero with calendar days", () => {
    const v = buildView({ ...base, settings: S(), family: "small", nowMs: riyadh("2026-12-12T22:00:00") });
    expect(v.hero?.code).toBe("COE 292");
    expect(v.hero?.bigNumber).toBe("3");
    expect(v.hero?.bigLabel).toBe("أيام");
  });

  it("shows empty and all-done states", () => {
    expect(buildView({ ...base, exams: [], settings: S(), family: "small", nowMs: 0 }).empty?.title).toBe("لم تختر أي مادة");
    const after = buildView({ ...base, settings: S({ lang: "en" }), family: "small", nowMs: riyadh("2026-12-30T00:00:00") });
    expect(after.empty?.title).toBe("Finals are over 🎉");
  });

  it("flags courses that disappeared from the latest official data", () => {
    const fresh = data.exams.filter((e) => e[0] !== "SWE363");
    const picked = pickExams(fresh, data.exams, ["SWE363", "ICS321"]);
    expect(picked.missingIds).toEqual(["SWE363"]);
    const v = buildView({ ...base, exams: picked.exams, missingIds: picked.missingIds, settings: S({ layout: "list" }), family: "large", nowMs: riyadh("2026-12-10T00:00:00") });
    expect(v.rows.find((r) => r.id === "SWE363")?.missing).toBe(true);
  });

  it("groups the timeline by Riyadh calendar day", () => {
    const v = buildView({ ...base, settings: S({ layout: "timeline", lang: "en" }), family: "large", nowMs: riyadh("2026-12-10T00:00:00") });
    expect(v.groups.map((g) => g.dayLabel)).toEqual(["Tue, Dec 15", "Thu, Dec 17", "Tue, Dec 22", "Wed, Dec 23", "Thu, Dec 24"]);
  });

  it("schedules the next refresh at the next meaningful change", () => {
    const e = [toExam(["X101", "X 101", "t", "2026-12-17", "08:00", ""] as WireExam)];
    expect(nextRefreshMs(e, riyadh("2026-12-17T07:00:00"), 6)).toBe(riyadh("2026-12-17T08:00:00"));
    expect(nextRefreshMs(e, riyadh("2026-12-16T22:00:00"), 6)).toBe(riyadh("2026-12-17T00:00:00"));
    expect(nextRefreshMs([], riyadh("2026-12-16T10:00:00"), 6)).toBe(riyadh("2026-12-16T16:00:00"));
  });
});

describe("finals design", () => {
  const data = termDataset();
  const F = (over: Partial<WidgetSettings> = {}) => sanitizeSettings({ ...DEFAULT_SETTINGS, ...over });
  const twelve = pickExams(data.exams, data.exams, data.exams.slice(0, 12).map((e) => e[0])).exams;
  const five = pickExams(data.exams, data.exams, ["ICS321", "SWE363", "ICS343", "COE292", "MATH201"]).exams;

  it("is the default design", () => {
    expect(DEFAULT_SETTINGS.layout).toBe("finals");
  });

  it("fits every size, language and course count, and keeps the next exam", () => {
    for (const family of ["small", "medium", "large"] as const)
      for (const lang of ["ar", "en"] as const)
        for (const exams of [five.slice(0, 1), five.slice(0, 2), five, twelve])
          for (const extras of [false, true])
            for (const now of ["2026-12-01T00:00:00", "2026-12-15T07:00:00", "2026-12-15T08:30:00"]) {
              const v = buildView({
                exams, settings: F({ lang, showTerm: extras, showLocation: extras }), family,
                nowMs: riyadh(now), termLabel: "Term 261", updatedAt: data.fetchedAt, stale: extras,
              });
              const label = `${family}/${lang}/${exams.length}/${extras}/${now}`;
              expect(v.finals, label).toBeTruthy();
              expect(estimateHeight(v), label).toBeLessThanOrEqual(contentHeight(family, "comfortable"));
              expect(v.finals!.next, label).toBeTruthy();
              expect(v.finals!.segments, label).toHaveLength(exams.length);
            }
  });

  it("gives each course its own color and counts finished exams", () => {
    const v = buildView({ exams: five, settings: F({ lang: "en" }), family: "large", nowMs: riyadh("2026-12-18T00:00:00"), termLabel: "Term 261", updatedAt: null });
    const f = v.finals!;
    expect(new Set(f.segments.map((s) => s.color)).size).toBe(5);
    expect(f.segments.map((s) => s.state)).toEqual(["done", "done", "done", "next", "later"]);
    expect(f.progressLabel).toBe("3/5 DONE");
    expect(f.header).toBe("FINALS");
    expect(f.glow).toBe(f.next!.color);
    // Spare room on the large widget shows the finished exams too, dimmed.
    expect(f.rows.map((r) => r.done)).toEqual([true, true, true, false, false]);
    expect(f.moreCount).toBe(0);
  });

  it("fits five courses on the large widget in both languages, with names and rooms", () => {
    for (const lang of ["ar", "en"] as const)
      for (const now of ["2026-12-10T21:00:00", "2026-12-18T10:00:00", "2026-12-22T09:30:00"]) {
        const v = buildView({ exams: five, settings: F({ lang, showTerm: true }), family: "large", nowMs: riyadh(now), termLabel: "Term 261", updatedAt: null });
        expect(v.finals!.rows, `${lang} ${now}`).toHaveLength(5);
        expect(v.finals!.moreCount).toBe(0);
        expect(v.finals!.rows.every((r) => r.title && r.location)).toBe(true);
      }
  });

  it("counts down in days and hours, then with a live timer, then says good luck", () => {
    const start = riyadhToEpochMs("2026-12-17", "19:00");
    expect(finalsBig(start, riyadh("2026-12-14T14:00:00"), "en")).toEqual({ kind: "text", value: "3", unit: "days 5h" });
    expect(finalsBig(start, riyadh("2026-12-14T14:00:00"), "ar")).toEqual({ kind: "text", value: "3", unit: "أيام 5س" });
    expect(finalsBig(start, riyadh("2026-12-17T09:00:00"), "en")).toEqual({ kind: "timer", targetMs: start });
    expect(finalsBig(start, riyadh("2026-12-17T19:10:00"), "en")).toMatchObject({ kind: "text", value: "NOW" });
  });

  it("shows the room instead of the course name on exam day", () => {
    const v = buildView({ exams: five, settings: F({ lang: "en" }), family: "medium", nowMs: riyadh("2026-12-15T06:00:00"), termLabel: "Term 261", updatedAt: null });
    expect(v.finals!.next!.code).toBe("COE 292");
    expect(v.finals!.nextSub).toBe(v.finals!.next!.location);
  });

  it("celebrates when every exam is over", () => {
    const v = buildView({ exams: five, settings: F({ lang: "en" }), family: "medium", nowMs: riyadh("2026-12-30T00:00:00"), termLabel: "Term 261", updatedAt: null });
    expect(v.finals!.next).toBeNull();
    expect(v.finals!.allDone?.title).toBe("Finals finished");
    expect(v.finals!.progressLabel).toBe("5/5 DONE");
  });
});
