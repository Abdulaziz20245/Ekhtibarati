import { WIDGET_CORE_SOURCE, WIDGET_RUNTIME_SOURCE } from "./core.generated";
import { sanitizeSettings, type Dataset, type WidgetSettings } from "./core";
import type { ScriptMeta } from "./runtime";

export const SCRIPT_VERSION = "1.0.0";
export const SCRIPT_NAME = "MyExams";

export interface ScriptInput {
  settings: WidgetSettings;
  /** Full dataset for the term; only the selected exams are embedded. */
  dataset: Dataset;
  ids: string[];
  rooms: Record<string, number>;
  siteUrl: string;
  previewFamily: ScriptMeta["previewFamily"];
  now?: Date;
}

/**
 * Serializes a value as a JavaScript literal. JSON is a subset of modern
 * JavaScript; the line separators are escaped for older parsers. Values are
 * never concatenated into code any other way, so no input can inject code.
 */
export function toJsLiteral(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(/[\u2028\u2029]/g, (c) =>
    c === "\u2028" ? "\\u2028" : "\\u2029",
  );
}

function normalizeSiteUrl(raw: string): string {
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("The site URL must use HTTPS");
  }
  return url.origin;
}

export function buildScriptParts(input: ScriptInput) {
  const settings = sanitizeSettings(input.settings);
  const origin = normalizeSiteUrl(input.siteUrl);
  const wanted = new Set(input.ids);
  const embedded: Dataset = {
    ...input.dataset,
    exams: input.dataset.exams.filter((e) => wanted.has(e[0])),
  };
  const ids = input.ids.filter((id) => embedded.exams.some((e) => e[0] === id));
  const rooms: Record<string, number> = {};
  for (const id of ids) {
    const r = input.rooms[id];
    if (typeof r === "number" && Number.isInteger(r) && r >= 0 && r < 20) rooms[id] = r;
  }
  const meta: ScriptMeta = {
    version: SCRIPT_VERSION,
    term: input.dataset.term,
    ids,
    rooms,
    syncUrl: `${origin}/api/exams/${input.dataset.term}`,
    openUrl: `${origin}/#${ids.map((id) => id.replace("#", "~")).join("-")}`,
    generatedAt: (input.now ?? new Date()).toISOString(),
    previewFamily: input.previewFamily,
    cacheHours: 6,
  };
  return { settings, embedded, meta };
}

export function generateScript(input: ScriptInput): string {
  const { settings, embedded, meta } = buildScriptParts(input);
  const header = [
    "// اختباراتي | MyExams — Scriptable widget",
    `// Version ${SCRIPT_VERSION}, generated ${meta.generatedAt}`,
    `// Website: ${new URL(meta.syncUrl).origin}`,
    "//",
    "// Unofficial student tool. Exam data comes from the KFUPM Registrar's",
    "// published final exam schedule; official announcements always prevail.",
    "// The script downloads exam data (JSON only, never code) at most every",
    `// ${meta.cacheHours} hours, keeps a local copy for offline use, and falls back`,
    "// to the data embedded below. It collects nothing about you.",
    "//",
    "// To change courses or the design, generate a new script on the website.",
  ].join("\n");

  return [
    header,
    "",
    `const SETTINGS = ${toJsLiteral(settings)};`,
    "",
    `const META = ${toJsLiteral(meta)};`,
    "",
    `const EMBEDDED_DATA = ${toJsLiteral(embedded)};`,
    "",
    "// ---- Widget core (shared with the website preview) ----",
    WIDGET_CORE_SOURCE,
    "",
    "// ---- Scriptable runtime ----",
    WIDGET_RUNTIME_SOURCE,
    "",
    "await main(",
    "  { ListWidget, Color, Font, LinearGradient, Point, Size, Rect, DrawContext, Request, FileManager, Script, config },",
    "  SETTINGS,",
    "  EMBEDDED_DATA,",
    "  META,",
    ");",
    "",
  ].join("\n");
}
