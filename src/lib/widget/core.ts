/**
 * Widget core: the single source of truth shared by the website's live preview
 * and the generated Scriptable script.
 *
 * This file is transpiled to plain JavaScript and inlined into every generated
 * script (see scripts/gen-widget-core.mjs), so it must stay dependency-free:
 * no imports, no runtime-only TypeScript features (enums, namespaces,
 * decorators), and no browser or Node APIs. Only types may be exported besides
 * functions and constants.
 */

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

export type Lang = "ar" | "en";
export type Layout = "finals" | "countdown" | "list" | "timeline";
export type ThemeMode = "system" | "light" | "dark";
export type BackgroundStyle = "plain" | "tint" | "gradient" | "accent";
export type FontStyle = "system" | "rounded";
export type Density = "comfortable" | "compact";
export type Clock = "12h" | "24h";
export type DateStyle = "weekday" | "date" | "both";
export type Family =
  | "small"
  | "medium"
  | "large"
  | "accessoryRectangular"
  | "accessoryInline"
  | "accessoryCircular";
export type Appearance = "light" | "dark";

/** Wire format of one exam entry: [id, code, title, date, time, location]. */
export type WireExam = [string, string, string, string, string, string];

export interface Dataset {
  v: 1;
  term: string;
  termLabel: string;
  /** "live" when fetched from the registrar, "snapshot" for the bundled verified copy. */
  source: "live" | "snapshot";
  /** ISO timestamp of the last successful retrieval of the official data. */
  fetchedAt: string;
  sourceUrl: string;
  exams: WireExam[];
}

export interface Exam {
  id: string;
  code: string;
  title: string;
  /** Riyadh calendar date, YYYY-MM-DD. */
  date: string;
  /** Riyadh wall-clock start time, HH:MM (24h). */
  time: string;
  location: string;
  /** Absolute start instant in epoch milliseconds. */
  startMs: number;
}

export interface WidgetSettings {
  v: 1;
  layout: Layout;
  theme: ThemeMode;
  accent: string;
  background: BackgroundStyle;
  font: FontStyle;
  density: Density;
  lang: Lang;
  clock: Clock;
  dateStyle: DateStyle;
  showCountdown: boolean;
  showTitle: boolean;
  showLocation: boolean;
  showHeading: boolean;
  heading: string;
  showTerm: boolean;
  showUpdated: boolean;
  showCompleted: boolean;
  highlightNext: boolean;
  /** 0 = as many as fit. */
  maxItems: number;
}

export type ExamStatus = "upcoming" | "tomorrow" | "today" | "started" | "done";

export type CountdownView =
  | { kind: "text"; text: string }
  | { kind: "timer"; targetMs: number };

export interface RowView {
  id: string;
  /** Exam start, epoch ms. */
  startMs: number;
  code: string;
  title: string | null;
  dateLabel: string;
  timeLabel: string;
  location: string | null;
  status: ExamStatus;
  countdown: CountdownView | null;
  highlight: boolean;
  /** The course is no longer in the latest official data. */
  missing: boolean;
}

export interface HeroView extends RowView {
  /** Large figure (e.g. "3") or null when a word is shown instead. */
  bigNumber: string | null;
  /** Caption under/next to the big figure: "days", "Today", ... */
  bigLabel: string;
}

export interface GroupView {
  dayLabel: string;
  rows: RowView[];
}

export interface Palette {
  bg: string;
  bg2: string;
  text: string;
  muted: string;
  accent: string;
  divider: string;
  pill: string;
  pillText: string;
  warn: string;
}

/** One exam in the "finals" design. */
export interface FinalsRow {
  id: string;
  code: string;
  title: string | null;
  /** "Sun 13 Dec" */
  dateLabel: string;
  /** "Sun 13" */
  shortDate: string;
  timeLabel: string;
  location: string | null;
  /** The course's own color, assigned in exam order. */
  color: string;
  done: boolean;
  next: boolean;
  missing: boolean;
}

export type FinalsBig = { kind: "text"; value: string; unit: string } | { kind: "timer"; targetMs: number };

/** The "finals" design: a dark card with a colored glow, per-course colors and a progress bar. */
export interface FinalsView {
  /** "NEXT UP", or the offline warning when data may be outdated. */
  label: string;
  next: FinalsRow | null;
  /** Line under the next exam's code: its name, or its room on exam day. */
  nextSub: string | null;
  big: FinalsBig | null;
  rows: FinalsRow[];
  moreCount: number;
  /** One segment per exam: done, next or later. */
  segments: { state: "done" | "next" | "later"; color: string }[];
  /** "2/5 DONE" */
  progressLabel: string;
  /** Large only: "FINALS · TERM 261". */
  header: string | null;
  /** Shown instead of the progress label when the widget could not refresh. */
  warning: string | null;
  /** Medium, when no exams follow the next one. */
  lastOne: { title: string; subtitle: string } | null;
  allDone: { tag: string; title: string; subtitle: string } | null;
  glow: string;
}

export interface View {
  family: Family;
  layout: Layout;
  lang: Lang;
  rtl: boolean;
  font: FontStyle;
  density: Density;
  gradient: boolean;
  palettes: { light: Palette; dark: Palette };
  /** "system" uses both palettes (dynamic colors); otherwise the fixed one. */
  theme: ThemeMode;
  heading: string | null;
  termLabel: string | null;
  hero: HeroView | null;
  rows: RowView[];
  groups: GroupView[];
  moreCount: number;
  /** False when "+N more" was dropped to keep more important content on screen. */
  moreVisible: boolean;
  empty: { title: string; subtitle: string } | null;
  footer: string | null;
  stale: boolean;
  finals: FinalsView | null;
}

export interface BuildViewInput {
  exams: Exam[];
  missingIds?: string[];
  settings: WidgetSettings;
  family: Family;
  nowMs: number;
  termLabel: string;
  /** ISO time the data was last confirmed against the official source. */
  updatedAt: string | null;
  /** True when the widget could not refresh and data may be outdated. */
  stale?: boolean;
  /** Room choice per exam id: index into parseLocation(), or -1 for all. */
  rooms?: Record<string, number>;
}

/* ------------------------------------------------------------------ */
/* Time                                                               */
/* ------------------------------------------------------------------ */

/** Asia/Riyadh is UTC+3 all year (no daylight saving time). */
export const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
/** No end times are published; an exam is shown as "started" for this long. */
export const STARTED_WINDOW_MS = 3 * 60 * 60 * 1000;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})$/;

/** Converts a Riyadh wall-clock date and time to epoch ms without Date parsing. */
export function riyadhToEpochMs(date: string, time: string): number {
  const d = DATE_RE.exec(date);
  const t = TIME_RE.exec(time);
  if (!d || !t) return NaN;
  const y = +d[1];
  const mo = +d[2];
  const da = +d[3];
  const h = +t[1];
  const mi = +t[2];
  if (mo < 1 || mo > 12 || da < 1 || da > 31 || h > 23 || mi > 59) return NaN;
  const ms = Date.UTC(y, mo - 1, da, h, mi) - RIYADH_OFFSET_MS;
  // Reject impossible dates such as 2026-02-31 (Date.UTC would roll them over).
  const check = new Date(ms + RIYADH_OFFSET_MS);
  if (check.getUTCDate() !== da || check.getUTCMonth() !== mo - 1) return NaN;
  return ms;
}

/** Days since the epoch, counted by the calendar in Riyadh. */
export function riyadhDayIndex(ms: number): number {
  return Math.floor((ms + RIYADH_OFFSET_MS) / DAY_MS);
}

/** Start of the next Riyadh calendar day after `ms`. */
export function nextRiyadhMidnight(ms: number): number {
  return (riyadhDayIndex(ms) + 1) * DAY_MS - RIYADH_OFFSET_MS;
}

/** Riyadh weekday 0 (Sunday) to 6 (Saturday). */
export function riyadhWeekday(ms: number): number {
  return new Date(ms + RIYADH_OFFSET_MS).getUTCDay();
}

export function examStatus(startMs: number, nowMs: number): ExamStatus {
  if (nowMs >= startMs + STARTED_WINDOW_MS) return "done";
  if (nowMs >= startMs) return "started";
  const diff = riyadhDayIndex(startMs) - riyadhDayIndex(nowMs);
  if (diff <= 0) return "today";
  if (diff === 1) return "tomorrow";
  return "upcoming";
}

/** Whole calendar days between today and the exam day, both in Riyadh. */
export function calendarDaysUntil(startMs: number, nowMs: number): number {
  return riyadhDayIndex(startMs) - riyadhDayIndex(nowMs);
}

/* ------------------------------------------------------------------ */
/* Text                                                               */
/* ------------------------------------------------------------------ */

const WEEKDAYS: Record<Lang, string[]> = {
  ar: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
};
const MONTHS: Record<Lang, string[]> = {
  ar: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

export const STRINGS: Record<Lang, Record<string, string>> = {
  ar: {
    heading: "اختباراتي",
    today: "اليوم",
    tomorrow: "غدًا",
    started: "بدأ",
    done: "انتهى",
    noCourses: "لم تختر أي مادة",
    noCoursesSub: "افتح اختباراتي واختر موادك",
    allDone: "انتهت اختباراتك 🎉",
    allDoneSub: "بالتوفيق في نتائجك",
    updated: "آخر تحديث",
    offline: "غير محدّث",
    more: "أخرى",
    missing: "تحقق من الجدول الرسمي",
    next: "الاختبار القادم",
    nextUp: "القادم",
    finals: "الاختبارات النهائية",
    doneOf: "{d}/{t} انتهت",
    lastOne: "آخر اختبار",
    finishStrong: "أنهِها بقوة 💪",
    now: "الآن",
    goodLuck: "بالتوفيق!",
    allDoneTag: "انتهت كلها",
    allDoneTitle: "انتهت النهائيات",
    allDoneBreak: "استمتع بالإجازة 🎉",
  },
  en: {
    heading: "My Exams",
    today: "Today",
    tomorrow: "Tomorrow",
    started: "Started",
    done: "Done",
    noCourses: "No courses selected",
    noCoursesSub: "Open MyExams to pick your courses",
    allDone: "Finals are over 🎉",
    allDoneSub: "Good luck with your results",
    updated: "Updated",
    offline: "Not updated",
    more: "more",
    missing: "Check official schedule",
    next: "Next exam",
    nextUp: "NEXT UP",
    finals: "FINALS",
    doneOf: "{d}/{t} DONE",
    lastOne: "Last one",
    finishStrong: "finish strong 💪",
    now: "NOW",
    goodLuck: "good luck!",
    allDoneTag: "ALL DONE",
    allDoneTitle: "Finals finished",
    allDoneBreak: "Enjoy the break 🎉",
  },
};

function pad2(n: number): string {
  return n < 10 ? "0" + n : String(n);
}

export function formatTime(ms: number, clock: Clock, lang: Lang): string {
  const d = new Date(ms + RIYADH_OFFSET_MS);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  if (clock === "24h") return pad2(h) + ":" + pad2(m);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const pm = h >= 12;
  const suffix = lang === "ar" ? (pm ? "م" : "ص") : pm ? "PM" : "AM";
  return h12 + ":" + pad2(m) + " " + suffix;
}

export function formatDate(ms: number, style: DateStyle, lang: Lang): string {
  const d = new Date(ms + RIYADH_OFFSET_MS);
  const wd = WEEKDAYS[lang][d.getUTCDay()];
  const day = d.getUTCDate();
  const month = MONTHS[lang][d.getUTCMonth()];
  const dm = lang === "ar" ? day + " " + month : month + " " + day;
  if (style === "weekday") return wd;
  if (style === "date") return dm;
  return lang === "ar" ? wd + " " + dm : wd + ", " + dm;
}

/** Arabic counted noun for days, following standard number agreement. */
function arabicDays(n: number): string {
  if (n === 1) return "يوم";
  if (n === 2) return "يومين";
  if (n >= 3 && n <= 10) return n + " أيام";
  return n + " يومًا";
}

export function formatHoursMinutes(ms: number, lang: Lang): string {
  const totalMin = Math.max(0, Math.ceil(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (lang === "ar") {
    if (h === 0) return "بعد " + m + " د";
    return "بعد " + h + " س" + (m ? " " + m + " د" : "");
  }
  if (h === 0) return "in " + m + "m";
  return "in " + h + "h" + (m ? " " + m + "m" : "");
}

/**
 * Countdown semantics: for exams on a later Riyadh calendar day the countdown
 * is the number of calendar days (not 24-hour periods). For exams later today
 * it is the exact time remaining, rendered as a live timer in the widget.
 */
export function countdownFor(startMs: number, nowMs: number, lang: Lang): CountdownView {
  const s = STRINGS[lang];
  const status = examStatus(startMs, nowMs);
  if (status === "done") return { kind: "text", text: s.done };
  if (status === "started") return { kind: "text", text: s.started };
  if (status === "today") return { kind: "timer", targetMs: startMs };
  if (status === "tomorrow") return { kind: "text", text: s.tomorrow };
  const days = calendarDaysUntil(startMs, nowMs);
  return { kind: "text", text: lang === "ar" ? "بعد " + arabicDays(days) : "in " + days + " days" };
}

/** Formats a timer like iOS's timer date style: M:SS under an hour, then H:MM:SS. */
export function formatTimer(targetMs: number, nowMs: number): string {
  const total = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return h > 0 ? h + ":" + pad2(m) + ":" + pad2(sec) : m + ":" + pad2(sec);
}

/* ------------------------------------------------------------------ */
/* Locations                                                          */
/* ------------------------------------------------------------------ */

export interface LocationOption {
  rooms: string;
  kind: "male" | "female" | "section" | "other" | "all";
  value: string;
}

/**
 * Splits the registrar's location text, e.g.
 * "54-021-3 (Male); 54-021-4 (Female)" or "24-120 (Sec: 01); 57-321 (Sec: 02, 03)",
 * into options a student can choose from. A location with no qualifiers yields one option.
 */
export function parseLocation(location: string): LocationOption[] {
  const parts = location
    .split(";")
    .map(function (p) {
      return p.trim();
    })
    .filter(Boolean);
  const out: LocationOption[] = [];
  for (let i = 0; i < parts.length; i++) {
    const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(parts[i]);
    if (!m) {
      out.push({ rooms: parts[i], kind: "other", value: "" });
      continue;
    }
    const q = m[2].trim();
    let kind: LocationOption["kind"] = "other";
    let value = q;
    if (/^males?$/i.test(q)) {
      kind = "male";
      value = "";
    } else if (/^females?$/i.test(q)) {
      kind = "female";
      value = "";
    } else {
      const sec = /^sec\s*:?\s*(.+)$/i.exec(q);
      if (sec) {
        kind = "section";
        value = sec[1].trim();
      }
    }
    out.push({ rooms: m[1].trim(), kind: kind, value: value });
  }
  return out;
}

export function locationOptionLabel(o: LocationOption, lang: Lang): string {
  if (o.kind === "male") return lang === "ar" ? "طلاب" : "Male";
  if (o.kind === "female") return lang === "ar" ? "طالبات" : "Female";
  if (o.kind === "section") return (lang === "ar" ? "شعبة " : "Sec ") + o.value;
  return o.value;
}

/** The room text to show for an exam given the student's choice (-1 = all). */
export function roomsFor(location: string, choice: number | undefined, lang: Lang): string {
  const opts = parseLocation(location);
  if (opts.length === 0) return "";
  if (opts.length === 1) return opts[0].rooms;
  if (typeof choice === "number" && choice >= 0 && choice < opts.length) return opts[choice].rooms;
  return opts
    .map(function (o) {
      const label = locationOptionLabel(o, lang);
      return label ? o.rooms + " (" + label + ")" : o.rooms;
    })
    .join(lang === "ar" ? "، " : "; ");
}

/* ------------------------------------------------------------------ */
/* Data validation                                                    */
/* ------------------------------------------------------------------ */

const ID_RE = /^[A-Z0-9]{2,10}(?:#\d{1,2})?$/;

function isStr(x: unknown, max: number): x is string {
  return typeof x === "string" && x.length <= max;
}

/**
 * Validates untrusted dataset JSON (from the network or a cache file).
 * Returns null when it is unusable. Never throws.
 */
export function validateDataset(input: unknown): Dataset | null {
  try {
    if (!input || typeof input !== "object") return null;
    const o = input as Record<string, unknown>;
    if (o.v !== 1) return null;
    if (!isStr(o.term, 6) || !/^\d{6}$/.test(o.term)) return null;
    if (!isStr(o.termLabel, 40)) return null;
    if (o.source !== "live" && o.source !== "snapshot") return null;
    if (!isStr(o.fetchedAt, 40) || isNaN(Date.parse(o.fetchedAt))) return null;
    if (!isStr(o.sourceUrl, 200)) return null;
    if (!Array.isArray(o.exams) || o.exams.length > 5000) return null;
    const exams: WireExam[] = [];
    for (let i = 0; i < o.exams.length; i++) {
      const e = o.exams[i];
      if (!Array.isArray(e) || e.length !== 6) continue;
      if (!isStr(e[0], 14) || !ID_RE.test(e[0])) continue;
      if (!isStr(e[1], 12) || !isStr(e[2], 160) || !isStr(e[5], 240)) continue;
      if (!isStr(e[3], 10) || !isStr(e[4], 5)) continue;
      if (isNaN(riyadhToEpochMs(e[3], e[4]))) continue;
      exams.push([e[0], e[1], e[2], e[3], e[4], e[5]]);
    }
    if (o.exams.length > 0 && exams.length === 0) return null;
    return {
      v: 1,
      term: o.term,
      termLabel: o.termLabel,
      source: o.source,
      fetchedAt: o.fetchedAt,
      sourceUrl: o.sourceUrl,
      exams: exams,
    };
  } catch (_e) {
    return null;
  }
}

export function toExam(w: WireExam): Exam {
  return {
    id: w[0],
    code: w[1],
    title: w[2],
    date: w[3],
    time: w[4],
    location: w[5],
    startMs: riyadhToEpochMs(w[3], w[4]),
  };
}

export function sortByStart(exams: Exam[]): Exam[] {
  return exams.slice().sort(function (a, b) {
    return a.startMs - b.startMs || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
  });
}

/**
 * Picks the student's exams from fresh data. Entries that disappeared from the
 * fresh data fall back to the previous copy and are flagged as missing so the
 * widget can ask the student to check the official schedule.
 */
export function pickExams(
  fresh: WireExam[],
  previous: WireExam[],
  ids: string[],
): { exams: Exam[]; missingIds: string[] } {
  const byId: Record<string, WireExam> = {};
  for (let i = 0; i < fresh.length; i++) byId[fresh[i][0]] = fresh[i];
  const prevById: Record<string, WireExam> = {};
  for (let i = 0; i < previous.length; i++) prevById[previous[i][0]] = previous[i];
  const exams: Exam[] = [];
  const missingIds: string[] = [];
  for (let i = 0; i < ids.length; i++) {
    const w = byId[ids[i]];
    if (w) exams.push(toExam(w));
    else if (prevById[ids[i]]) {
      exams.push(toExam(prevById[ids[i]]));
      missingIds.push(ids[i]);
    }
  }
  return { exams: sortByStart(exams), missingIds: missingIds };
}

/* ------------------------------------------------------------------ */
/* Settings                                                           */
/* ------------------------------------------------------------------ */

export const ACCENT_PRESETS: { id: string; hex: string }[] = [
  { id: "green", hex: "#0E7A5A" },
  { id: "teal", hex: "#0F7C8C" },
  { id: "blue", hex: "#2563EB" },
  { id: "indigo", hex: "#5B4FD6" },
  { id: "rose", hex: "#D23B62" },
  { id: "amber", hex: "#C77A12" },
  { id: "graphite", hex: "#4A5550" },
];

export const DEFAULT_SETTINGS: WidgetSettings = {
  v: 1,
  layout: "finals",
  theme: "system",
  accent: "#0E7A5A",
  background: "plain",
  font: "system",
  density: "comfortable",
  lang: "ar",
  clock: "12h",
  dateStyle: "both",
  showCountdown: true,
  showTitle: true,
  showLocation: true,
  showHeading: true,
  heading: "",
  showTerm: false,
  showUpdated: false,
  showCompleted: false,
  highlightNext: true,
  maxItems: 0,
};

export const HEADING_MAX = 24;

function pick<T extends string>(value: unknown, allowed: T[], fallback: T): T {
  return typeof value === "string" && (allowed as string[]).indexOf(value) !== -1 ? (value as T) : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function isHexColor(x: unknown): x is string {
  return typeof x === "string" && /^#[0-9A-Fa-f]{6}$/.test(x);
}

/**
 * Coerces untrusted settings into a valid, readable configuration.
 * Unknown values fall back to defaults; unsupported combinations are fixed.
 */
export function sanitizeSettings(input: unknown): WidgetSettings {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  const s: WidgetSettings = {
    v: 1,
    layout: pick(o.layout, ["finals", "countdown", "list", "timeline"], d.layout),
    theme: pick(o.theme, ["system", "light", "dark"], d.theme),
    accent: isHexColor(o.accent) ? o.accent.toUpperCase() : d.accent,
    background: pick(o.background, ["plain", "tint", "gradient", "accent"], d.background),
    font: pick(o.font, ["system", "rounded"], d.font),
    density: pick(o.density, ["comfortable", "compact"], d.density),
    lang: pick(o.lang, ["ar", "en"], d.lang),
    clock: pick(o.clock, ["12h", "24h"], d.clock),
    dateStyle: pick(o.dateStyle, ["weekday", "date", "both"], d.dateStyle),
    showCountdown: bool(o.showCountdown, d.showCountdown),
    showTitle: bool(o.showTitle, d.showTitle),
    showLocation: bool(o.showLocation, d.showLocation),
    showHeading: bool(o.showHeading, d.showHeading),
    heading: typeof o.heading === "string" ? o.heading.replace(/\s+/g, " ").trim().slice(0, HEADING_MAX) : "",
    showTerm: bool(o.showTerm, d.showTerm),
    showUpdated: bool(o.showUpdated, d.showUpdated),
    showCompleted: bool(o.showCompleted, d.showCompleted),
    highlightNext: bool(o.highlightNext, d.highlightNext),
    maxItems:
      typeof o.maxItems === "number" && isFinite(o.maxItems) ? Math.max(0, Math.min(8, Math.round(o.maxItems))) : 0,
  };
  // A gradient needs fixed colors: dynamic (system) colors are only reliable for solid fills.
  if (s.theme === "system" && s.background === "gradient") s.background = "tint";
  return s;
}

/* ------------------------------------------------------------------ */
/* Color                                                              */
/* ------------------------------------------------------------------ */

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = function (v: number) {
    const s = Math.max(0, Math.min(255, Math.round(v))).toString(16);
    return s.length === 1 ? "0" + s : s;
  };
  return ("#" + h(r) + h(g) + h(b)).toUpperCase();
}

/** Linear blend: t = 0 returns a, t = 1 returns b. */
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}

export function luminance(hex: string): number {
  const c = hexToRgb(hex).map(function (v) {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** WCAG 2 contrast ratio. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Darkens or lightens `fg` until it reaches `ratio` against every background. */
export function ensureContrast(fg: string, bgs: string[], ratio: number): string {
  const worst = function (c: string) {
    return Math.min.apply(
      null,
      bgs.map(function (b) {
        return contrast(c, b);
      }),
    );
  };
  if (worst(fg) >= ratio) return fg;
  const avgLum =
    bgs.reduce(function (sum, b) {
      return sum + luminance(b);
    }, 0) / bgs.length;
  const target = avgLum > 0.3 ? "#000000" : "#FFFFFF";
  for (let t = 0.05; t <= 1.0001; t += 0.05) {
    const c = mix(fg, target, t);
    if (worst(c) >= ratio) return c;
  }
  return target;
}

const BASE: Record<Appearance, { bg: string; text: string; muted: string; divider: string }> = {
  light: { bg: "#FFFFFF", text: "#111714", muted: "#5E6A64", divider: "#E3E7E5" },
  dark: { bg: "#161B19", text: "#F2F5F3", muted: "#9DA8A2", divider: "#2B322F" },
};

export function resolvePalette(settings: WidgetSettings, appearance: Appearance): Palette {
  const base = BASE[appearance];
  const accent = settings.accent;
  const warn = appearance === "light" ? "#B45309" : "#F59E0B";
  if (settings.background === "accent") {
    // Pick whichever text color reads best on the accent, then make sure it passes.
    const onAccent = contrast("#FFFFFF", accent) >= contrast("#111714", accent) ? "#FFFFFF" : "#111714";
    const bg = appearance === "dark" ? mix(accent, "#000000", 0.35) : accent;
    const text = ensureContrast(onAccent, [bg], 4.5);
    return {
      bg: bg,
      bg2: bg,
      text: text,
      muted: ensureContrast(mix(text, bg, 0.3), [bg], 3),
      accent: text,
      divider: mix(text, bg, 0.75),
      pill: mix(text, bg, 0.82),
      pillText: text,
      warn: text,
    };
  }
  let bg = base.bg;
  let bg2 = base.bg;
  if (settings.background === "tint") {
    bg = mix(base.bg, accent, appearance === "light" ? 0.07 : 0.12);
    bg2 = bg;
  } else if (settings.background === "gradient") {
    bg2 = mix(base.bg, accent, appearance === "light" ? 0.2 : 0.32);
  }
  const accentText = ensureContrast(accent, [bg, bg2], 3.2);
  const pill = mix(bg, accent, appearance === "light" ? 0.12 : 0.22);
  return {
    bg: bg,
    bg2: bg2,
    text: ensureContrast(base.text, [bg, bg2], 7),
    muted: ensureContrast(base.muted, [bg, bg2], 4.5),
    accent: accentText,
    divider: settings.background === "plain" ? base.divider : mix(bg, base.text, 0.12),
    pill: pill,
    pillText: ensureContrast(accent, [pill], 4.5),
    warn: ensureContrast(warn, [bg, bg2], 3),
  };
}

/* ------------------------------------------------------------------ */
/* Type scale (points), shared by the preview and the Scriptable renderer */
/* ------------------------------------------------------------------ */

export const TYPE_SCALE = {
  padding: { comfortable: 14, compact: 11 },
  rowGap: { comfortable: 7, compact: 4 },
  heading: 12,
  code: 14,
  meta: 11,
  countdown: 11,
  heroNumber: { small: 40, medium: 40, large: 54 },
  heroLabel: 14,
  heroCode: { small: 17, medium: 17, large: 22 },
  heroMeta: 12,
  footer: 10,
};

/* ------------------------------------------------------------------ */
/* View model                                                         */
/* ------------------------------------------------------------------ */

/* Height budget. The renderer cannot measure text, so the view model is fitted
 * to an estimate of what iOS draws: line height = font size x factor (Arabic
 * text needs more), on the smallest common widget heights (iPhone mini).    */
export const WIDGET_HEIGHTS = { small: 155, medium: 155, large: 345 };

export function lineHeightFactor(lang: Lang): number {
  return lang === "ar" ? 1.28 : 1.2;
}

/** Line height used for the big countdown figure (digits only). */
export const FIGURE_LINE = 1.2;

function sizeKey(f: Family): "small" | "medium" | "large" {
  return f === "large" ? "large" : f === "medium" ? "medium" : "small";
}

function lh(v: View, pt: number): number {
  return Math.ceil(pt * lineHeightFactor(v.lang));
}

export function contentHeight(family: Family, density: Density): number {
  return WIDGET_HEIGHTS[sizeKey(family)] - 2 * TYPE_SCALE.padding[density];
}

function headerHeight(v: View): number {
  return v.heading || v.termLabel ? lh(v, TYPE_SCALE.heading) + (v.density === "compact" ? 4 : 6) : 0;
}

function footerHeight(v: View): number {
  return v.footer || (v.moreCount > 0 && v.moreVisible) ? 4 + lh(v, TYPE_SCALE.footer) : 0;
}

export function heroHeight(v: View, hero: HeroView): number {
  const k = sizeKey(v.family);
  const big = TYPE_SCALE.heroNumber[k];
  let fig: number;
  if (hero.bigNumber !== null) fig = Math.ceil(big * FIGURE_LINE);
  else if (hero.countdown && hero.countdown.kind === "timer")
    fig = lh(v, TYPE_SCALE.heroLabel) + Math.ceil(Math.round(big * 0.62) * FIGURE_LINE);
  else fig = lh(v, Math.round(big * 0.6));
  let h = fig + (v.family === "small" ? 2 : 4) + lh(v, TYPE_SCALE.heroCode[k]) + lh(v, TYPE_SCALE.heroMeta);
  if (hero.title) h += lh(v, TYPE_SCALE.meta) * (v.family === "large" ? 2 : 1);
  if (hero.location) h += lh(v, TYPE_SCALE.meta);
  return h;
}

function stackHeight(heights: number[], gap: number): number {
  let h = 0;
  for (let i = 0; i < heights.length; i++) h += heights[i] + (i > 0 ? gap : 0);
  return h;
}

function listRowHeight(v: View, r: RowView): number {
  return lh(v, TYPE_SCALE.code) + (r.title ? lh(v, TYPE_SCALE.meta) : 0) + lh(v, TYPE_SCALE.meta) + (r.highlight ? 10 : 0);
}

function timelineHeight(v: View): number {
  const gap = TYPE_SCALE.rowGap[v.density];
  const rowH = Math.max(lh(v, 13), lh(v, TYPE_SCALE.meta), lh(v, TYPE_SCALE.countdown));
  let h = 0;
  for (let g = 0; g < v.groups.length; g++) {
    if (g > 0) h += gap + 2;
    h += lh(v, TYPE_SCALE.meta);
    for (let i = 0; i < v.groups[g].rows.length; i++) h += 3 + rowH + (v.groups[g].rows[i].highlight ? 6 : 0);
  }
  return h;
}

/** Estimated height of everything inside the widget's padding. */
export function estimateHeight(v: View): number {
  if (v.finals) return finalsHeight(v);
  const gap = TYPE_SCALE.rowGap[v.density];
  let body = 0;
  if (v.empty) {
    body = lh(v, 15) * 2 + 3 + lh(v, TYPE_SCALE.meta) * 2;
  } else if (v.layout === "countdown" && v.hero) {
    const hero = heroHeight(v, v.hero);
    if (v.family === "medium" && v.rows.length > 0) {
      const small = lh(v, 13) + lh(v, TYPE_SCALE.meta);
      body = Math.max(hero, stackHeight(v.rows.map(function () { return small; }), gap));
    } else {
      body =
        hero +
        (v.rows.length
          ? 10 + stackHeight(v.rows.map(function (r) { return listRowHeight(v, r); }), gap)
          : 0);
    }
  } else if (v.layout === "timeline") {
    body = timelineHeight(v);
  } else {
    body = stackHeight(v.rows.map(function (r) { return listRowHeight(v, r); }), gap);
  }
  return headerHeight(v) + body + footerHeight(v);
}

/** Small widgets and the medium countdown's columns are narrow: drop the weekday when both are asked for. */
function narrowDateStyle(input: BuildViewInput): DateStyle {
  const s = input.settings;
  const narrow = input.family === "small" || (input.family === "medium" && s.layout === "countdown");
  return narrow && s.dateStyle === "both" ? "date" : s.dateStyle;
}

function rowFor(e: Exam, input: BuildViewInput, highlight: boolean, missing: boolean): RowView {
  const s = input.settings;
  const status = examStatus(e.startMs, input.nowMs);
  return {
    id: e.id,
    startMs: e.startMs,
    code: e.code,
    title: s.showTitle ? e.title : null,
    dateLabel: formatDate(e.startMs, narrowDateStyle(input), s.lang),
    timeLabel: formatTime(e.startMs, s.clock, s.lang),
    location: s.showLocation ? roomsFor(e.location, input.rooms ? input.rooms[e.id] : undefined, s.lang) || null : null,
    status: status,
    // A small timeline has no room for it; its day headers already say when.
    countdown:
      s.showCountdown && !(input.family === "small" && s.layout === "timeline")
        ? countdownFor(e.startMs, input.nowMs, s.lang)
        : null,
    highlight: highlight,
    missing: missing,
  };
}

function heroFor(row: RowView, e: Exam, input: BuildViewInput): HeroView {
  const lang = input.settings.lang;
  const t = STRINGS[lang];
  const st = row.status;
  let bigNumber: string | null = null;
  let bigLabel = "";
  if (st === "upcoming") {
    const days = calendarDaysUntil(e.startMs, input.nowMs);
    bigNumber = String(days);
    bigLabel = lang === "ar" ? (days === 2 ? "يومان" : days <= 10 ? "أيام" : "يومًا") : "days";
  } else if (st === "tomorrow") bigLabel = t.tomorrow;
  else if (st === "today") bigLabel = t.today;
  else if (st === "started") bigLabel = t.started;
  else bigLabel = t.done;
  const hero: HeroView = {
    id: row.id,
    startMs: row.startMs,
    code: row.code,
    title: row.title,
    dateLabel: row.dateLabel,
    timeLabel: row.timeLabel,
    location: row.location,
    status: row.status,
    countdown: row.countdown,
    highlight: row.highlight,
    missing: row.missing,
    bigNumber: bigNumber,
    bigLabel: bigLabel,
  };
  return hero;
}

function dayKey(ms: number): number {
  return riyadhDayIndex(ms);
}

export function buildView(input: BuildViewInput): View {
  const s = input.settings;
  const lang = s.lang;
  const t = STRINGS[lang];
  const family = input.family;
  const missing = input.missingIds || [];
  const all = sortByStart(input.exams);
  const visible = s.showCompleted
    ? all
    : all.filter(function (e) {
        return examStatus(e.startMs, input.nowMs) !== "done";
      });
  const nextIdx = visible.findIndex(function (e) {
    return examStatus(e.startMs, input.nowMs) !== "done";
  });

  const view: View = {
    family: family,
    layout: s.layout,
    lang: lang,
    rtl: lang === "ar",
    font: s.font,
    density: s.density,
    gradient: s.background === "gradient",
    palettes: { light: resolvePalette(s, "light"), dark: resolvePalette(s, "dark") },
    theme: s.theme,
    heading: s.showHeading ? s.heading || t.heading : null,
    termLabel: s.showTerm ? (lang === "ar" ? input.termLabel.replace(/^Term\s+/, "الفصل ") : input.termLabel) : null,
    hero: null,
    rows: [],
    groups: [],
    moreCount: 0,
    moreVisible: true,
    empty: null,
    footer: null,
    stale: !!input.stale,
    finals: null,
  };

  if (input.stale && input.updatedAt) {
    view.footer = "⚠︎ " + t.offline + " · " + formatDate(Date.parse(input.updatedAt), "date", lang);
  } else if (s.showUpdated && input.updatedAt) {
    view.footer = t.updated + " " + formatDate(Date.parse(input.updatedAt), "date", lang);
  }

  if (s.layout === "finals" && family.indexOf("accessory") !== 0) {
    view.heading = null;
    view.termLabel = null;
    view.footer = null;
    buildFinals(input, view);
    if (all.length === 0) view.empty = { title: t.noCourses, subtitle: t.noCoursesSub };
    return view;
  }
  if (all.length === 0) {
    view.empty = { title: t.noCourses, subtitle: t.noCoursesSub };
    return view;
  }
  if (nextIdx === -1 && !s.showCompleted) {
    view.empty = { title: t.allDone, subtitle: t.allDoneSub };
    return view;
  }

  const isMissing = function (id: string) {
    return missing.indexOf(id) !== -1;
  };
  const isAccessory = family.indexOf("accessory") === 0;
  let pool = visible;
  // The hero is always the next exam that is not done.
  const heroExam = visible[nextIdx >= 0 ? nextIdx : 0];

  if (s.layout === "countdown" || isAccessory) {
    if (heroExam) {
      view.hero = heroFor(rowFor(heroExam, input, true, isMissing(heroExam.id)), heroExam, input);
      pool = visible.filter(function (e) {
        return e.id !== heroExam.id && examStatus(e.startMs, input.nowMs) !== "done";
      });
    }
  }

  let cap = s.maxItems > 0 ? (s.layout === "countdown" ? Math.max(0, s.maxItems - 1) : s.maxItems) : pool.length;
  if (isAccessory || (s.layout === "countdown" && family === "small")) cap = 0;
  cap = Math.min(cap, pool.length);

  const rowCache: Record<string, RowView> = {};
  const place = function (n: number): void {
    // In list and timeline, keep the view anchored on what is next, not on old exams.
    let start = 0;
    if (s.layout !== "countdown" && s.showCompleted && nextIdx > 0 && pool.length > n) {
      start = Math.max(0, Math.min(nextIdx - 1, pool.length - n));
    }
    const shown = pool.slice(start, start + n);
    view.moreCount = Math.max(0, pool.length - start - shown.length);
    view.rows = shown.map(function (e) {
      if (!rowCache[e.id]) {
        const hl = s.highlightNext && s.layout !== "countdown" && heroExam !== undefined && e.id === heroExam.id;
        rowCache[e.id] = rowFor(e, input, hl, isMissing(e.id));
      }
      return rowCache[e.id];
    });
    view.groups = [];
    if (s.layout === "timeline") {
      let current: GroupView | null = null;
      let currentKey = -1;
      for (let i = 0; i < shown.length; i++) {
        const k = dayKey(shown[i].startMs);
        if (!current || k !== currentKey) {
          current = { dayLabel: formatDate(shown[i].startMs, "both", lang), rows: [] };
          currentKey = k;
          view.groups.push(current);
        }
        current.rows.push(view.rows[i]);
      }
    }
  };

  if (isAccessory) {
    place(0);
    return view;
  }

  // Try every combination of row count, "+N more", hero detail and the title
  // row, and keep the best one that fits. In order of importance: the hero's
  // room, the widget title, as many rows as possible, the "+N more" hint, and
  // the hero's course name.
  const fullHero = view.hero;
  const heading = view.heading;
  const termLabel = view.termLabel;
  const hasHeader = heading !== null || termLabel !== null;
  const budget = contentHeight(family, s.density);
  const apply = function (n: number, more: boolean, drop: number): void {
    place(n);
    view.moreVisible = more;
    view.heading = drop & 4 ? null : heading;
    view.termLabel = drop & 4 ? null : termLabel;
    if (fullHero) {
      view.hero = Object.assign({}, fullHero, {
        title: drop & 1 ? null : fullHero.title,
        location: drop & 2 ? null : fullHero.location,
      });
    }
  };
  let best: { score: number; n: number; more: boolean; drop: number } | null = null;
  for (let n = cap; n >= 0; n--) {
    for (let m = 0; m < 2; m++) {
      for (let drop = 0; drop < 8; drop++) {
        if (!fullHero && drop & 3) continue;
        if (!hasHeader && drop & 4) continue;
        apply(n, m === 0, drop);
        if (estimateHeight(view) > budget) continue;
        const keptRoom = !fullHero || !fullHero.location || !(drop & 2);
        const keptTitle = !fullHero || !fullHero.title || !(drop & 1);
        const keptHeader = !(drop & 4);
        const moreOk = view.moreCount === 0 || view.moreVisible;
        const score = (keptRoom ? 1000 : 0) + (keptHeader ? 200 : 0) + n * 10 + (moreOk ? 5 : 0) + (keptTitle ? 2 : 0);
        if (!best || score > best.score) best = { score: score, n: n, more: m === 0, drop: drop };
      }
    }
  }
  // Nothing fits only with extreme settings; then show the leanest version.
  if (best) apply(best.n, best.more, best.drop);
  else apply(0, false, 7);
  return view;
}

/* ------------------------------------------------------------------ */
/* The "finals" design                                                */
/* ------------------------------------------------------------------ */

/** Each course gets its own color, in exam order. Chosen to read on FINALS_BG. */
export const COURSE_COLORS = ["#FF9F6B", "#7C9CFF", "#C38BFF", "#4FD1C5", "#FF7AA8", "#FFD166", "#7CF2B0", "#F59BD6"];
export const FINALS_BG = "#0E1124";
export const FINALS_GLOW = "#3B4BFF";
export const FINALS_DONE = "#7CF2B0";

/** Font sizes (points) of the finals design, shared by the preview and the Scriptable renderer. */
export const FINALS_SCALE = {
  padding: 14,
  label: 10,
  code: { small: 22, medium: 22, large: 26 },
  sub: 11,
  big: { small: 40, medium: 40, large: 46 },
  timer: { small: 32, medium: 32, large: 37 },
  unit: 12,
  date: 12,
  rowCode: 13,
  rowMeta: 10,
  rowGap: 6,
  cardGap: 4,
  cardPad: 4,
  /** Large: space above and below the progress bar. */
  barGapTop: 8,
  barGapBottom: 10,
  bar: 5,
  header: 11,
  progress: 9,
  allDone: 20,
};

function flh(lang: Lang, pt: number): number {
  return Math.ceil(pt * lineHeightFactor(lang));
}

function arabicDayWord(n: number): string {
  if (n === 1) return "يوم";
  if (n >= 2 && n <= 10) return "أيام";
  return "يومًا";
}

/** The big countdown: whole days and hours, a live timer in the last 24 hours, then "NOW". */
export function finalsBig(startMs: number, nowMs: number, lang: Lang): FinalsBig {
  const t = STRINGS[lang];
  const ms = startMs - nowMs;
  if (ms <= 0) return { kind: "text", value: t.now, unit: t.goodLuck };
  if (ms < DAY_MS) return { kind: "timer", targetMs: startMs };
  const days = Math.floor(ms / DAY_MS);
  const hours = Math.floor((ms % DAY_MS) / 3600000);
  const unit = lang === "ar" ? arabicDayWord(days) + " " + hours + "س" : (days === 1 ? "day" : "days") + " " + hours + "h";
  return { kind: "text", value: String(days), unit: unit };
}

function finalsShortDate(ms: number, lang: Lang): string {
  const d = new Date(ms + RIYADH_OFFSET_MS);
  return WEEKDAYS[lang][d.getUTCDay()] + " " + d.getUTCDate();
}

function finalsBigHeight(lang: Lang, big: FinalsBig | null, k: "small" | "medium" | "large"): number {
  if (!big) return 0;
  if (big.kind === "timer") return Math.ceil(FINALS_SCALE.timer[k] * FIGURE_LINE);
  return Math.max(Math.ceil(FINALS_SCALE.big[k] * FIGURE_LINE), flh(lang, FINALS_SCALE.unit));
}

function finalsHeroHeight(v: View, f: FinalsView): number {
  const k = sizeKey(v.family);
  const L = v.lang;
  if (!f.next) {
    return flh(L, FINALS_SCALE.label) + 4 + flh(L, FINALS_SCALE.allDone) + flh(L, FINALS_SCALE.date) + 4;
  }
  return (
    flh(L, FINALS_SCALE.label) +
    2 +
    flh(L, FINALS_SCALE.code[k]) +
    (f.nextSub ? flh(L, FINALS_SCALE.sub) : 0) +
    4 +
    finalsBigHeight(L, f.big, k) +
    2 +
    flh(L, FINALS_SCALE.date)
  );
}

function finalsRowHeight(v: View): number {
  return flh(v.lang, FINALS_SCALE.rowCode) + flh(v.lang, FINALS_SCALE.rowMeta);
}

function finalsCardHeight(v: View): number {
  return 2 * FINALS_SCALE.cardPad + finalsRowHeight(v);
}

/** Estimated height of the finals design inside the widget's padding. */
export function finalsHeight(v: View): number {
  const f = v.finals;
  if (!f) return 0;
  const L = v.lang;
  const more = f.moreCount > 0 ? 4 + flh(L, FINALS_SCALE.rowMeta) : 0;
  if (v.empty) return flh(L, 15) * 2 + 3 + flh(L, TYPE_SCALE.meta) * 2;
  if (v.family === "small") return finalsHeroHeight(v, f) + 8 + FINALS_SCALE.bar;
  if (v.family === "medium") {
    let right: number;
    if (f.lastOne) right = flh(L, FINALS_SCALE.rowCode) + flh(L, FINALS_SCALE.sub);
    else right = stackHeight(f.rows.map(function () { return finalsRowHeight(v); }), FINALS_SCALE.rowGap) + more;
    right += 4 + flh(L, FINALS_SCALE.progress) + 4 + 4;
    return Math.max(finalsHeroHeight(v, f), right);
  }
  const top = f.next
    ? Math.max(
        flh(L, FINALS_SCALE.label) + flh(L, FINALS_SCALE.code.large) + flh(L, FINALS_SCALE.date),
        finalsBigHeight(L, f.big, "large"),
      )
    : finalsHeroHeight(v, f);
  return (
    flh(L, FINALS_SCALE.header) +
    8 +
    top +
    FINALS_SCALE.barGapTop +
    FINALS_SCALE.bar +
    FINALS_SCALE.barGapBottom +
    stackHeight(f.rows.map(function () { return finalsCardHeight(v); }), FINALS_SCALE.cardGap) +
    (f.moreCount > 0 ? 1 + flh(L, FINALS_SCALE.rowMeta) : 0)
  );
}

function buildFinals(input: BuildViewInput, view: View): FinalsView {
  const s = input.settings;
  const lang = s.lang;
  const t = STRINGS[lang];
  const family = input.family;
  const now = input.nowMs;
  const missing = input.missingIds || [];
  const all = sortByStart(input.exams);
  const isDone = function (e: Exam) {
    return examStatus(e.startMs, now) === "done";
  };
  const upcoming = all.filter(function (e) {
    return !isDone(e);
  });
  const nextExam = upcoming.length ? upcoming[0] : null;
  const colorOf: Record<string, string> = {};
  for (let i = 0; i < all.length; i++) colorOf[all[i].id] = COURSE_COLORS[i % COURSE_COLORS.length];

  const row = function (e: Exam): FinalsRow {
    return {
      id: e.id,
      code: e.code,
      title: s.showTitle ? e.title : null,
      dateLabel: formatDate(e.startMs, "both", lang).replace(",", ""),
      shortDate: finalsShortDate(e.startMs, lang),
      timeLabel: formatTime(e.startMs, s.clock, lang),
      location: s.showLocation ? roomsFor(e.location, input.rooms ? input.rooms[e.id] : undefined, lang) || null : null,
      color: colorOf[e.id],
      done: isDone(e),
      next: nextExam !== null && e.id === nextExam.id,
      missing: missing.indexOf(e.id) !== -1,
    };
  };

  const doneCount = all.length - upcoming.length;
  const next = nextExam ? row(nextExam) : null;
  let nextSub: string | null = null;
  if (next && nextExam) {
    const st = examStatus(nextExam.startMs, now);
    // On exam day the room matters more than the course name.
    nextSub = (st === "today" || st === "started") && next.location ? next.location : next.title || next.location;
  }
  let header: string | null = null;
  if (family === "large" && s.showHeading) {
    header = s.heading || t.finals;
    if (s.showTerm) header += " · " + (lang === "ar" ? input.termLabel.replace(/^Term\s+/, "الفصل ") : input.termLabel);
  }
  const f: FinalsView = {
    label: t.nextUp,
    next: next,
    nextSub: nextSub,
    big: nextExam ? finalsBig(nextExam.startMs, now, lang) : null,
    rows: [],
    moreCount: 0,
    segments: all.map(function (e) {
      return {
        state: isDone(e) ? "done" : nextExam && e.id === nextExam.id ? "next" : "later",
        color: colorOf[e.id],
      } as FinalsView["segments"][number];
    }),
    progressLabel: t.doneOf.replace("{d}", String(doneCount)).replace("{t}", String(all.length)),
    header: header,
    warning: input.stale ? "⚠︎ " + t.offline : null,
    lastOne: null,
    allDone: nextExam || all.length === 0 ? null : { tag: t.allDoneTag, title: t.allDoneTitle, subtitle: t.allDoneBreak },
    glow: next ? next.color : FINALS_DONE,
  };
  view.finals = f;
  if (all.length === 0 || family === "small") {
    if (family === "small" && f.nextSub && finalsHeight(view) > contentHeight("small", "comfortable")) f.nextSub = null;
    return f;
  }

  let pool: Exam[];
  let cap: number;
  if (family === "medium") {
    pool = nextExam ? upcoming.slice(1) : all.slice(-3);
    cap = Math.min(pool.length, s.maxItems > 0 ? Math.max(0, s.maxItems - 1) : 3);
    if (nextExam && pool.length === 0) f.lastOne = { title: t.lastOne, subtitle: t.finishStrong };
  } else {
    pool = s.showCompleted || !nextExam ? all : upcoming;
    cap = Math.min(pool.length, s.maxItems > 0 ? s.maxItems : pool.length);
  }
  const nextIdx = nextExam ? pool.indexOf(nextExam) : -1;
  const budget = contentHeight(family, "comfortable");
  const fullSub = f.nextSub;
  const place = function (n: number): void {
    let start = 0;
    if (family === "large" && nextIdx > 0 && pool.length > n) start = Math.max(0, Math.min(nextIdx - 1, pool.length - n));
    if (family === "medium" && !nextExam) start = Math.max(0, pool.length - n);
    f.rows = pool.slice(start, start + n).map(row);
    f.moreCount = family === "medium" && !nextExam ? 0 : Math.max(0, pool.length - start - f.rows.length);
  };
  for (let n = cap; n >= 0; n--) {
    place(n);
    f.nextSub = fullSub;
    if (finalsHeight(view) <= budget) return backfillDone(f);
    f.nextSub = null;
    if (finalsHeight(view) <= budget) return backfillDone(f);
  }
  place(0);
  return f;

  // Large: when every upcoming exam fits and room is left, show the most recent
  // finished ones above them (dimmed, with a check) instead of empty space.
  function backfillDone(fv: FinalsView): FinalsView {
    if (family !== "large" || pool !== upcoming || fv.moreCount > 0 || fv.rows.length < upcoming.length) return fv;
    const done = all.slice(0, all.length - upcoming.length);
    for (let i = done.length - 1; i >= 0; i--) {
      if (s.maxItems > 0 && fv.rows.length >= s.maxItems) break;
      const prev = fv.rows;
      fv.rows = [row(done[i])].concat(prev);
      if (finalsHeight(view) > budget) {
        fv.rows = prev;
        break;
      }
    }
    return fv;
  }
}

/**
 * When the widget should next be redrawn: at the next exam state change
 * (start, end of the "started" window) or the next Riyadh midnight, and at
 * least every `maxHours`. iOS treats this as a hint, not a schedule.
 */
export function nextRefreshMs(exams: Exam[], nowMs: number, maxHours: number): number {
  let next = Math.min(nextRiyadhMidnight(nowMs), nowMs + maxHours * 3600 * 1000);
  for (let i = 0; i < exams.length; i++) {
    const a = exams[i].startMs;
    const b = a + STARTED_WINDOW_MS;
    if (a > nowMs && a < next) next = a;
    if (b > nowMs && b < next) next = b;
  }
  return Math.max(next, nowMs + 5 * 60 * 1000);
}
