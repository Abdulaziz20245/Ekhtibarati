import { DEFAULT_SETTINGS, sanitizeSettings, type Lang, type WidgetSettings } from "@/lib/widget/core";

/**
 * Browser-local preferences. Stored in localStorage under a versioned
 * envelope; everything restored is validated, and anything unreadable falls
 * back to defaults. Nothing identifies the student or leaves the device.
 */
export const STORAGE_KEY = "myexams:prefs";
export const PREFS_VERSION = 1;
export const MAX_COURSES = 12;

export type SiteTheme = "system" | "light" | "dark";
export type PreviewSize = "small" | "medium" | "large";

export interface Prefs {
  siteLang: Lang;
  siteTheme: SiteTheme;
  term: string;
  courses: string[];
  rooms: Record<string, number>;
  widget: WidgetSettings;
  previewSize: PreviewSize;
}

export function defaultPrefs(term: string): Prefs {
  return {
    siteLang: "ar",
    siteTheme: "system",
    term,
    courses: [],
    rooms: {},
    widget: { ...DEFAULT_SETTINGS },
    previewSize: "medium",
  };
}

const ID_RE = /^[A-Z0-9]{2,10}(?:#\d{1,2})?$/;

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

export function sanitizePrefs(input: unknown, term: string): Prefs {
  const d = defaultPrefs(term);
  if (!input || typeof input !== "object") return d;
  const o = input as Record<string, unknown>;
  const storedTerm = typeof o.term === "string" ? o.term : term;
  // Selections from another term refer to other exams, so they are not carried over.
  const sameTerm = storedTerm === term;
  const courses = sameTerm && Array.isArray(o.courses)
    ? [...new Set(o.courses.filter((c): c is string => typeof c === "string" && ID_RE.test(c)))].slice(0, MAX_COURSES)
    : [];
  const rooms: Record<string, number> = {};
  if (sameTerm && o.rooms && typeof o.rooms === "object") {
    for (const [k, v] of Object.entries(o.rooms as Record<string, unknown>)) {
      if (courses.includes(k) && typeof v === "number" && Number.isInteger(v) && v >= -1 && v < 20) rooms[k] = v;
    }
  }
  return {
    siteLang: oneOf(o.siteLang, ["ar", "en"] as const, d.siteLang),
    siteTheme: oneOf(o.siteTheme, ["system", "light", "dark"] as const, d.siteTheme),
    term,
    courses,
    rooms,
    widget: sanitizeSettings(o.widget),
    previewSize: oneOf(o.previewSize, ["small", "medium", "large"] as const, d.previewSize),
  };
}

/** Upgrades older stored shapes. Version 1 is the first; future versions add steps here. */
export function migrate(envelope: { v?: unknown; data?: unknown }): unknown {
  if (envelope.v === PREFS_VERSION) return envelope.data;
  return null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function getStorage(): StorageLike | null {
  try {
    const s = window.localStorage;
    const probe = "__myexams_probe__";
    s.setItem(probe, "1");
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export function loadPrefs(storage: StorageLike | null, term: string): Prefs {
  if (!storage) return defaultPrefs(term);
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return defaultPrefs(term);
    const parsed = JSON.parse(raw) as { v?: unknown; data?: unknown };
    return sanitizePrefs(migrate(parsed), term);
  } catch {
    // Corrupted JSON: start fresh rather than failing.
    return defaultPrefs(term);
  }
}

export function savePrefs(storage: StorageLike | null, prefs: Prefs): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ v: PREFS_VERSION, data: prefs }));
    return true;
  } catch {
    return false;
  }
}

export function clearPrefs(storage: StorageLike | null): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Reads courses from a shared link such as "#ICS321-SWE363" (also the widget's tap URL). */
export function coursesFromHash(hash: string, validIds: Set<string>): string[] {
  const body = decodeURIComponent(hash.replace(/^#/, "")).toUpperCase();
  if (!body || body.length > 200) return [];
  const ids = body
    .split(/[-,\s]+/)
    .map((s) => s.replace(/\s+/g, "").replace("~", "#"))
    .filter((id) => validIds.has(id));
  return [...new Set(ids)].slice(0, MAX_COURSES);
}
