import { describe, expect, it } from "vitest";
import { normalizeCourseCode, normalizeDate, normalizeRows, normalizeTime } from "@/lib/exams/normalize";

const row = (over: Record<string, unknown> = {}) => ({
  course_number: "SWE 363", course_title: "Web Engineering", time: "19:00", date: "17-Dec-2026",
  day: "Thursday", location: "54-021-9 (Male); 54-021-10 (Female)", period: "15", term_code: "202610", ...over,
});

describe("normalization", () => {
  it("normalizes course codes with any spacing", () => {
    expect(normalizeCourseCode("AE  211")).toEqual({ code: "AE 211", key: "AE211" });
    expect(normalizeCourseCode("ACCT110")).toEqual({ code: "ACCT 110", key: "ACCT110" });
    expect(normalizeCourseCode("ics 321")).toEqual({ code: "ICS 321", key: "ICS321" });
    expect(normalizeCourseCode("NOT A CODE")).toBeNull();
  });

  it("parses dates strictly", () => {
    expect(normalizeDate("21-Dec-2026")).toBe("2026-12-21");
    expect(normalizeDate("1-Jan-2027")).toBe("2027-01-01");
    expect(normalizeDate("31-Feb-2027")).toBeNull();
    expect(normalizeDate("2026-12-21")).toBeNull();
    expect(normalizeDate("21-Foo-2026")).toBeNull();
  });

  it("parses times strictly", () => {
    expect(normalizeTime("8:00")).toBe("08:00");
    expect(normalizeTime("19:00")).toBe("19:00");
    expect(normalizeTime("24:00")).toBeNull();
    expect(normalizeTime("7 PM")).toBeNull();
  });

  it("rejects malformed rows and rows from other terms instead of guessing", () => {
    const r = normalizeRows([row(), row({ date: "soon" }), row({ term_code: "202520" }), null, 5], "202610");
    expect(r.exams).toHaveLength(1);
    expect(r.rejected).toBe(4);
  });

  it("keeps multiple entries of the same course apart, in time order", () => {
    const r = normalizeRows(
      [row({ time: "19:00", location: "B" }), row({ time: "8:00", location: "A" })],
      "202610",
    );
    expect(r.exams.map((e) => [e[0], e[4], e[5]])).toEqual([
      ["SWE363", "08:00", "A"],
      ["SWE363#2", "19:00", "B"],
    ]);
  });

  it("counts weekday mismatches between the registrar's day and the date", () => {
    expect(normalizeRows([row({ day: "Monday" })], "202610").weekdayMismatches).toBe(1);
    expect(normalizeRows([row()], "202610").weekdayMismatches).toBe(0);
  });
});
