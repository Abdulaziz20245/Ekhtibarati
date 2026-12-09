import { riyadhToEpochMs, riyadhWeekday, type WireExam } from "@/lib/widget/core";

/** One row of https://registrar.kfupm.edu.sa/api/final-examination-schedule */
export interface RegistrarRow {
  course_number: string;
  course_title: string;
  time: string;
  date: string;
  day: string | null;
  location: string | null;
  period: string | null;
  term_code: string;
}

export interface NormalizeReport {
  exams: WireExam[];
  rejected: number;
  weekdayMismatches: number;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKDAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** "AE  211" → { code: "AE 211", key: "AE211" } */
export function normalizeCourseCode(raw: string): { code: string; key: string } | null {
  const m = /^([A-Za-z]{2,4})\s*(\d{3}[A-Za-z]?)$/.exec(raw.trim());
  if (!m) return null;
  const dept = m[1].toUpperCase();
  const num = m[2].toUpperCase();
  return { code: `${dept} ${num}`, key: dept + num };
}

/** "21-Dec-2026" → "2026-12-21" (strict, no Date parsing). */
export function normalizeDate(raw: string): string | null {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(raw.trim());
  if (!m) return null;
  const month = MONTHS.indexOf(m[2].toUpperCase());
  if (month < 0) return null;
  const iso = `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return Number.isNaN(riyadhToEpochMs(iso, "00:00")) ? null : iso;
}

/** "8:00" → "08:00" */
export function normalizeTime(raw: string): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

export function isRegistrarRow(x: unknown): x is RegistrarRow {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  const optional = (v: unknown) => v === null || v === undefined || typeof v === "string";
  return (
    typeof o.course_number === "string" &&
    typeof o.course_title === "string" &&
    typeof o.time === "string" &&
    typeof o.date === "string" &&
    typeof o.term_code === "string" &&
    optional(o.day) &&
    optional(o.location) &&
    optional(o.period)
  );
}

/**
 * Converts registrar rows into the app's wire format. Rows that cannot be
 * parsed are dropped and counted, never guessed. Courses with more than one
 * exam entry keep every entry under distinct ids (ICS321, ICS321#2, ...).
 */
export function normalizeRows(rows: unknown[], term: string): NormalizeReport {
  let rejected = 0;
  let weekdayMismatches = 0;
  const parsed: { key: string; tuple: WireExam; start: number }[] = [];
  for (const row of rows) {
    if (!isRegistrarRow(row) || row.term_code !== term) {
      rejected++;
      continue;
    }
    const course = normalizeCourseCode(row.course_number);
    const date = normalizeDate(row.date);
    const time = normalizeTime(row.time);
    const title = clean(row.course_title).slice(0, 160);
    if (!course || !date || !time) {
      rejected++;
      continue;
    }
    const start = riyadhToEpochMs(date, time);
    if (row.day && WEEKDAYS[riyadhWeekday(start)] !== row.day.trim().toUpperCase()) weekdayMismatches++;
    parsed.push({
      key: course.key,
      start,
      tuple: [course.key, course.code, title, date, time, clean(row.location ?? "").slice(0, 240)],
    });
  }
  parsed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.start - b.start));
  const seen = new Map<string, number>();
  const exams: WireExam[] = parsed.map(({ key, tuple }) => {
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return n === 1 ? tuple : [`${key}#${n}`, ...tuple.slice(1)] as WireExam;
  });
  return { exams, rejected, weekdayMismatches };
}
