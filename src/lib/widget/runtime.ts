/**
 * Scriptable runtime: loads data (network → local cache → embedded copy),
 * builds the shared view model and renders it with Scriptable's widget API.
 *
 * Like core.ts, this file is transpiled and inlined into generated scripts.
 * The import below exists for type checking only; the generator strips it
 * because the core functions are defined in the same script scope.
 * Scriptable globals are passed in through `api` so this module never touches
 * globals directly, which keeps it testable with a mock runtime.
 */
import {
  buildView,
  formatHoursMinutes,
  nextRefreshMs,
  pickExams,
  sanitizeSettings,
  TYPE_SCALE,
  validateDataset,
  type Dataset,
  type Family,
  type HeroView,
  type Palette,
  type RowView,
  type View,
} from "./core";

/* Minimal structural types for the parts of the Scriptable API we use. */
interface SColor {
  readonly hex?: string;
}
interface SFont {
  readonly name?: string;
}
interface SText {
  textColor: SColor;
  font: SFont;
  lineLimit: number;
  minimumScaleFactor: number;
  textOpacity: number;
  leftAlignText(): void;
  rightAlignText(): void;
  centerAlignText(): void;
}
interface SDate extends SText {
  applyTimerStyle(): void;
}
interface SStack {
  backgroundColor: SColor;
  cornerRadius: number;
  spacing: number;
  size: unknown;
  layoutHorizontally(): void;
  layoutVertically(): void;
  centerAlignContent(): void;
  topAlignContent(): void;
  bottomAlignContent(): void;
  setPadding(top: number, leading: number, bottom: number, trailing: number): void;
  addText(text: string): SText;
  addDate(date: Date): SDate;
  addStack(): SStack;
  addSpacer(length?: number | null): unknown;
}
interface SWidget {
  backgroundColor: SColor;
  backgroundGradient: unknown;
  refreshAfterDate: Date;
  url: string;
  spacing: number;
  setPadding(top: number, leading: number, bottom: number, trailing: number): void;
  addText(text: string): SText;
  addDate(date: Date): SDate;
  addStack(): SStack;
  addSpacer(length?: number | null): unknown;
  presentSmall(): Promise<void>;
  presentMedium(): Promise<void>;
  presentLarge(): Promise<void>;
  presentAccessoryRectangular?(): Promise<void>;
}
interface SFileManager {
  documentsDirectory(): string;
  joinPath(a: string, b: string): string;
  fileExists(p: string): boolean;
  readString(p: string): string;
  writeString(p: string, s: string): void;
  remove(p: string): void;
}
interface SRequest {
  timeoutInterval: number;
  headers: Record<string, string>;
  response: { statusCode?: number } | null;
  loadJSON(): Promise<unknown>;
}
interface SGradient {
  colors: SColor[];
  locations: number[];
  startPoint: unknown;
  endPoint: unknown;
}

type FontFactory = (size: number) => SFont;

export interface ScriptableAPI {
  ListWidget: new () => SWidget;
  Color: { new (hex: string, alpha?: number): SColor; dynamic(light: SColor, dark: SColor): SColor };
  Font: Record<string, FontFactory>;
  LinearGradient: new () => SGradient;
  Point: new (x: number, y: number) => unknown;
  Request: new (url: string) => SRequest;
  FileManager: { local(): SFileManager };
  Script: { setWidget(w: SWidget): void; complete(): void };
  config: { runsInWidget: boolean; widgetFamily: string | null };
}

export interface ScriptMeta {
  version: string;
  term: string;
  ids: string[];
  rooms: Record<string, number>;
  syncUrl: string;
  openUrl: string;
  generatedAt: string;
  previewFamily: "small" | "medium" | "large";
  cacheHours: number;
}

interface Loaded {
  dataset: Dataset;
  origin: "network" | "cache" | "embedded";
  checkedAt: number;
}

const STALE_CHECK_MS = 48 * 3600 * 1000;
const STALE_DATA_MS = 7 * 24 * 3600 * 1000;

/* ------------------------------------------------------------------ */
/* Data                                                               */
/* ------------------------------------------------------------------ */

function cachePath(api: ScriptableAPI, term: string): string | null {
  try {
    const fm = api.FileManager.local();
    return fm.joinPath(fm.documentsDirectory(), "myexams-" + term + ".json");
  } catch (_e) {
    return null;
  }
}

function readCache(api: ScriptableAPI, term: string): { savedAt: number; dataset: Dataset } | null {
  const path = cachePath(api, term);
  if (!path) return null;
  const fm = api.FileManager.local();
  try {
    if (!fm.fileExists(path)) return null;
    const parsed = JSON.parse(fm.readString(path)) as { savedAt?: unknown; data?: unknown };
    const dataset = validateDataset(parsed && parsed.data);
    if (!dataset || typeof parsed.savedAt !== "number" || dataset.term !== term) throw new Error("bad cache");
    return { savedAt: parsed.savedAt, dataset: dataset };
  } catch (_e) {
    // A corrupted cache must never break the widget: discard it and move on.
    try {
      fm.remove(path);
    } catch (_ignored) {
      /* nothing else to do */
    }
    return null;
  }
}

function writeCache(api: ScriptableAPI, term: string, dataset: Dataset, savedAt: number): void {
  const path = cachePath(api, term);
  if (!path) return;
  try {
    api.FileManager.local().writeString(path, JSON.stringify({ savedAt: savedAt, data: dataset }));
  } catch (_e) {
    /* caching is best effort */
  }
}

async function fetchDataset(api: ScriptableAPI, meta: ScriptMeta): Promise<Dataset | null> {
  try {
    const req = new api.Request(meta.syncUrl);
    req.timeoutInterval = 12;
    req.headers = { Accept: "application/json" };
    const json = await req.loadJSON();
    const status = req.response && req.response.statusCode;
    if (typeof status === "number" && status !== 200) return null;
    const dataset = validateDataset(json);
    return dataset && dataset.term === meta.term ? dataset : null;
  } catch (_e) {
    return null;
  }
}

export async function loadData(
  api: ScriptableAPI,
  embedded: Dataset,
  meta: ScriptMeta,
  nowMs: number,
): Promise<Loaded> {
  const cache = readCache(api, meta.term);
  const maxAge = meta.cacheHours * 3600 * 1000;
  if (cache && cache.savedAt <= nowMs && nowMs - cache.savedAt < maxAge) {
    return { dataset: cache.dataset, origin: "cache", checkedAt: cache.savedAt };
  }
  const fresh = await fetchDataset(api, meta);
  if (fresh) {
    writeCache(api, meta.term, fresh, nowMs);
    return { dataset: fresh, origin: "network", checkedAt: nowMs };
  }
  if (cache) return { dataset: cache.dataset, origin: "cache", checkedAt: cache.savedAt };
  const generated = Date.parse(meta.generatedAt);
  return { dataset: embedded, origin: "embedded", checkedAt: isNaN(generated) ? nowMs : generated };
}

/* ------------------------------------------------------------------ */
/* Rendering helpers                                                  */
/* ------------------------------------------------------------------ */

type ColorKey = keyof Palette;
type Weight = "regular" | "medium" | "semibold" | "bold" | "heavy";
type Parent = SStack | SWidget;

interface Ctx {
  api: ScriptableAPI;
  view: View;
  nowMs: number;
  rtl: boolean;
}

function color(ctx: Ctx, key: ColorKey): SColor {
  const p = ctx.view.palettes;
  const C = ctx.api.Color;
  if (ctx.view.theme === "system") return C.dynamic(new C(p.light[key]), new C(p.dark[key]));
  return new C(ctx.view.theme === "dark" ? p.dark[key] : p.light[key]);
}

function font(ctx: Ctx, weight: Weight, size: number): SFont {
  const name = weight + (ctx.view.font === "rounded" ? "RoundedSystemFont" : "SystemFont");
  const factory = ctx.api.Font[name] || ctx.api.Font.systemFont;
  return factory(size);
}

function styled(t: SText, ctx: Ctx, key: ColorKey, weight: Weight, size: number, lines?: number): SText {
  t.textColor = color(ctx, key);
  t.font = font(ctx, weight, size);
  t.lineLimit = lines || 1;
  t.minimumScaleFactor = 0.75;
  return t;
}

function hstack(parent: Parent): SStack {
  const s = parent.addStack();
  s.layoutHorizontally();
  s.centerAlignContent();
  return s;
}

function vstack(parent: Parent): SStack {
  const s = parent.addStack();
  s.layoutVertically();
  return s;
}

/**
 * Adds a single line of text aligned to the reading start. Scriptable lays
 * out stacks left-to-right, so Arabic lines are pushed right with a spacer.
 */
function line(ctx: Ctx, parent: Parent, text: string, key: ColorKey, weight: Weight, size: number, lines?: number): SText {
  const row = hstack(parent);
  if (ctx.rtl) row.addSpacer();
  const t = styled(row.addText(text), ctx, key, weight, size, lines);
  if (ctx.rtl) t.rightAlignText();
  if (!ctx.rtl) row.addSpacer();
  return t;
}

/** Adds slot builders in reading order (start → end), mirrored for Arabic. */
function slots(ctx: Ctx, row: SStack, builders: Array<(s: SStack) => void>): void {
  const list = ctx.rtl ? builders.slice().reverse() : builders;
  for (let i = 0; i < list.length; i++) list[i](row);
}

function countdownNode(ctx: Ctx, parent: Parent, row: RowView, size: number, weight: Weight): void {
  const cd = row.countdown;
  if (!cd) return;
  if (cd.kind === "timer") {
    // A live timer keeps counting between refreshes, which iOS schedules on its own.
    const d = parent.addDate(new Date(cd.targetMs));
    d.applyTimerStyle();
    styled(d, ctx, "accent", weight, size);
    // Keep the timer from claiming all free space in a row.
    if (ctx.rtl) d.leftAlignText();
    else d.rightAlignText();
    return;
  }
  styled(parent.addText(cd.text), ctx, row.status === "done" ? "muted" : "accent", weight, size);
}

function metaText(row: RowView, includeLocation: boolean): string {
  const parts = [row.dateLabel, row.timeLabel];
  if (includeLocation && row.location) parts.push(row.location);
  return parts.join(" · ");
}

/* ------------------------------------------------------------------ */
/* Sections                                                           */
/* ------------------------------------------------------------------ */

function header(ctx: Ctx, parent: Parent): void {
  const v = ctx.view;
  if (!v.heading && !v.termLabel) return;
  const row = hstack(parent);
  slots(ctx, row, [
    function (s) {
      if (v.heading) styled(s.addText(v.heading), ctx, "accent", "bold", TYPE_SCALE.heading);
    },
    function (s) {
      s.addSpacer();
    },
    function (s) {
      if (v.termLabel) styled(s.addText(v.termLabel), ctx, "muted", "medium", TYPE_SCALE.meta);
    },
  ]);
  parent.addSpacer(ctx.view.density === "compact" ? 4 : 6);
}

function footer(ctx: Ctx, parent: Parent): void {
  const v = ctx.view;
  const more =
    v.moreCount > 0 && v.moreVisible ? "+" + v.moreCount + " " + (v.lang === "ar" ? "أخرى" : "more") : "";
  if (!v.footer && !more) return;
  parent.addSpacer(4);
  const row = hstack(parent);
  slots(ctx, row, [
    function (s) {
      if (more) styled(s.addText(more), ctx, "muted", "semibold", TYPE_SCALE.footer);
    },
    function (s) {
      s.addSpacer();
    },
    function (s) {
      if (v.footer) styled(s.addText(v.footer), ctx, v.stale ? "warn" : "muted", "medium", TYPE_SCALE.footer);
    },
  ]);
}

function heroBlock(ctx: Ctx, parent: Parent, hero: HeroView, family: Family): void {
  const big = TYPE_SCALE.heroNumber[family === "large" ? "large" : family === "medium" ? "medium" : "small"];
  const codeSize = TYPE_SCALE.heroCode[family === "large" ? "large" : family === "medium" ? "medium" : "small"];
  const figure = hstack(parent);
  figure.bottomAlignContent();
  slots(ctx, figure, [
    function (s) {
      if (hero.bigNumber !== null) {
        styled(s.addText(hero.bigNumber), ctx, "accent", "heavy", big);
        s.addSpacer(5);
        const label = styled(s.addText(hero.bigLabel), ctx, "accent", "semibold", TYPE_SCALE.heroLabel);
        label.lineLimit = 1;
      } else if (hero.countdown && hero.countdown.kind === "timer") {
        const st = vstack(s);
        styled(st.addText(hero.bigLabel), ctx, "accent", "semibold", TYPE_SCALE.heroLabel);
        const d = st.addDate(new Date(hero.countdown.targetMs));
        d.applyTimerStyle();
        styled(d, ctx, "accent", "heavy", Math.round(big * 0.62));
      } else {
        styled(s.addText(hero.bigLabel), ctx, "accent", "heavy", Math.round(big * 0.6));
      }
    },
    function (s) {
      s.addSpacer();
    },
  ]);
  parent.addSpacer(family === "small" ? 2 : 4);
  line(ctx, parent, hero.code + (hero.missing ? " ⚠︎" : ""), "text", "bold", codeSize);
  if (hero.title) line(ctx, parent, hero.title, "muted", "medium", TYPE_SCALE.meta, family === "large" ? 2 : 1);
  line(ctx, parent, hero.dateLabel + " · " + hero.timeLabel, "muted", "medium", TYPE_SCALE.heroMeta);
  if (hero.location) line(ctx, parent, hero.location, "muted", "regular", TYPE_SCALE.meta);
}

function listRow(ctx: Ctx, parent: Parent, row: RowView, compactMeta: boolean): void {
  const box = vstack(parent);
  if (row.highlight) {
    box.backgroundColor = color(ctx, "pill");
    box.cornerRadius = 9;
    box.setPadding(5, 8, 5, 8);
  }
  const top = hstack(box);
  slots(ctx, top, [
    function (s) {
      const t = styled(
        s.addText(row.code + (row.missing ? " ⚠︎" : "")),
        ctx,
        row.status === "done" ? "muted" : "text",
        "semibold",
        TYPE_SCALE.code,
      );
      if (row.status === "done") t.textOpacity = 0.7;
    },
    function (s) {
      s.addSpacer();
    },
    function (s) {
      countdownNode(ctx, s, row, TYPE_SCALE.countdown, "semibold");
    },
  ]);
  if (row.title) line(ctx, box, row.title, "muted", "medium", TYPE_SCALE.meta);
  line(ctx, box, metaText(row, !compactMeta), "muted", "regular", TYPE_SCALE.meta);
}

function smallRow(ctx: Ctx, parent: Parent, row: RowView): void {
  const top = hstack(parent);
  slots(ctx, top, [
    function (s) {
      styled(s.addText(row.code), ctx, "text", "semibold", 13);
    },
    function (s) {
      s.addSpacer();
    },
    function (s) {
      if (row.countdown && row.countdown.kind === "text")
        styled(s.addText(row.countdown.text), ctx, "accent", "semibold", TYPE_SCALE.countdown);
      else if (row.countdown) countdownNode(ctx, s, row, TYPE_SCALE.countdown, "semibold");
    },
  ]);
  line(ctx, parent, row.dateLabel + " · " + row.timeLabel, "muted", "regular", TYPE_SCALE.meta);
}

function emptyBlock(ctx: Ctx, parent: Parent): void {
  const e = ctx.view.empty;
  if (!e) return;
  parent.addSpacer();
  line(ctx, parent, e.title, "text", "bold", 15, 2);
  parent.addSpacer(3);
  line(ctx, parent, e.subtitle, "muted", "medium", TYPE_SCALE.meta, 2);
  parent.addSpacer();
}

function rowsBlock(ctx: Ctx, parent: Parent, rows: RowView[]): void {
  const gap = TYPE_SCALE.rowGap[ctx.view.density];
  for (let i = 0; i < rows.length; i++) {
    if (i > 0) parent.addSpacer(gap);
    listRow(ctx, parent, rows[i], ctx.view.family !== "large");
  }
}

function timelineBlock(ctx: Ctx, parent: Parent): void {
  const groups = ctx.view.groups;
  const gap = TYPE_SCALE.rowGap[ctx.view.density];
  for (let g = 0; g < groups.length; g++) {
    if (g > 0) parent.addSpacer(gap + 2);
    line(ctx, parent, "● " + groups[g].dayLabel, "accent", "bold", TYPE_SCALE.meta);
    for (let i = 0; i < groups[g].rows.length; i++) {
      const row = groups[g].rows[i];
      parent.addSpacer(3);
      const r = hstack(parent);
      if (row.highlight) {
        r.backgroundColor = color(ctx, "pill");
        r.cornerRadius = 8;
        r.setPadding(3, 6, 3, 6);
      }
      slots(ctx, r, [
        function (s) {
          styled(s.addText(row.timeLabel), ctx, "muted", "medium", TYPE_SCALE.meta);
          s.addSpacer(8);
        },
        function (s) {
          styled(s.addText(row.code + (row.missing ? " ⚠︎" : "")), ctx, "text", "semibold", 13);
          if (row.title) {
            s.addSpacer(6);
            styled(s.addText(row.title), ctx, "muted", "regular", TYPE_SCALE.meta);
          }
        },
        function (s) {
          s.addSpacer();
        },
        function (s) {
          countdownNode(ctx, s, row, TYPE_SCALE.countdown, "semibold");
        },
      ]);
    }
  }
}

function accessory(ctx: Ctx, w: SWidget, family: Family): void {
  const hero = ctx.view.hero;
  const lang = ctx.view.lang;
  const short = function (h: HeroView): string {
    if (h.bigNumber !== null) return h.bigNumber + (lang === "ar" ? " " + h.bigLabel : "d");
    if (h.countdown && h.countdown.kind === "timer") return formatHoursMinutes(h.countdown.targetMs - ctx.nowMs, lang);
    return h.bigLabel;
  };
  if (!hero) {
    w.addText(ctx.view.empty ? ctx.view.empty.title : "—");
    return;
  }
  if (family === "accessoryInline") {
    w.addText(hero.code + " · " + short(hero));
    return;
  }
  if (family === "accessoryCircular") {
    const t = w.addText(hero.bigNumber !== null ? hero.bigNumber : short(hero));
    t.font = ctx.api.Font.boldSystemFont(hero.bigNumber !== null ? 24 : 12);
    t.centerAlignText();
    const c = w.addText(hero.code);
    c.font = ctx.api.Font.mediumSystemFont(9);
    c.centerAlignText();
    return;
  }
  const a = w.addText(lang === "ar" ? "الاختبار القادم" : "Next exam");
  a.font = ctx.api.Font.semiboldSystemFont(11);
  a.textOpacity = 0.8;
  const b = w.addText(hero.code + " · " + short(hero));
  b.font = ctx.api.Font.boldSystemFont(15);
  const c = w.addText(hero.dateLabel + " · " + hero.timeLabel);
  c.font = ctx.api.Font.mediumSystemFont(12);
  if (ctx.rtl) {
    a.rightAlignText();
    b.rightAlignText();
    c.rightAlignText();
  }
}

export function renderWidget(api: ScriptableAPI, view: View, nowMs: number): SWidget {
  const ctx: Ctx = { api: api, view: view, nowMs: nowMs, rtl: view.rtl };
  const w = new api.ListWidget();
  const family = view.family;
  if (family.indexOf("accessory") === 0) {
    accessory(ctx, w, family);
    return w;
  }
  const pad = TYPE_SCALE.padding[view.density];
  w.setPadding(pad, pad, pad, pad);
  if (view.gradient && view.theme !== "system") {
    const g = new api.LinearGradient();
    const p = view.theme === "dark" ? view.palettes.dark : view.palettes.light;
    g.colors = [new api.Color(p.bg), new api.Color(p.bg2)];
    g.locations = [0, 1];
    g.startPoint = new api.Point(0, 0);
    g.endPoint = new api.Point(1, 1);
    w.backgroundGradient = g;
  } else {
    w.backgroundColor = color(ctx, "bg");
  }

  header(ctx, w);
  if (view.empty) {
    emptyBlock(ctx, w);
    footer(ctx, w);
    return w;
  }

  if (view.layout === "countdown" && view.hero) {
    if (family === "medium" && view.rows.length > 0) {
      // Two columns: the hero at the reading start, upcoming exams beside it.
      const cols = hstack(w);
      cols.topAlignContent();
      cols.spacing = 14;
      const first = vstack(cols);
      const second = vstack(cols);
      const heroCol = ctx.rtl ? second : first;
      const listCol = ctx.rtl ? first : second;
      heroBlock(ctx, heroCol, view.hero, family);
      for (let i = 0; i < view.rows.length; i++) {
        if (i > 0) listCol.addSpacer(TYPE_SCALE.rowGap[view.density]);
        smallRow(ctx, listCol, view.rows[i]);
      }
    } else {
      heroBlock(ctx, w, view.hero, family);
      if (view.rows.length > 0) {
        w.addSpacer(10);
        rowsBlock(ctx, w, view.rows);
      }
    }
  } else if (view.layout === "timeline") {
    timelineBlock(ctx, w);
  } else {
    rowsBlock(ctx, w, view.rows);
  }
  w.addSpacer();
  footer(ctx, w);
  return w;
}

/* ------------------------------------------------------------------ */
/* Entry point                                                        */
/* ------------------------------------------------------------------ */

function resolveFamily(widgetFamily: string | null, fallback: ScriptMeta["previewFamily"]): Family {
  const allowed = ["small", "medium", "large", "accessoryRectangular", "accessoryInline", "accessoryCircular"];
  if (widgetFamily === "extraLarge") return "large";
  return widgetFamily && allowed.indexOf(widgetFamily) !== -1 ? (widgetFamily as Family) : fallback;
}

export async function main(
  api: ScriptableAPI,
  settingsInput: unknown,
  embeddedInput: unknown,
  meta: ScriptMeta,
): Promise<SWidget> {
  const nowMs = Date.now();
  const settings = sanitizeSettings(settingsInput);
  const embedded = validateDataset(embeddedInput);
  let widget: SWidget;
  try {
    if (!embedded) throw new Error("Invalid embedded data");
    const loaded = await loadData(api, embedded, meta, nowMs);
    const picked = pickExams(loaded.dataset.exams, embedded.exams, meta.ids);
    const stale = nowMs - loaded.checkedAt > STALE_CHECK_MS || nowMs - Date.parse(loaded.dataset.fetchedAt) > STALE_DATA_MS;
    const family = resolveFamily(api.config.widgetFamily, meta.previewFamily);
    const view = buildView({
      exams: picked.exams,
      missingIds: picked.missingIds,
      settings: settings,
      family: family,
      nowMs: nowMs,
      termLabel: loaded.dataset.termLabel,
      updatedAt: loaded.dataset.fetchedAt,
      stale: stale,
      rooms: meta.rooms,
    });
    widget = renderWidget(api, view, nowMs);
    widget.refreshAfterDate = new Date(nextRefreshMs(picked.exams, nowMs, meta.cacheHours));
  } catch (_e) {
    widget = new api.ListWidget();
    const t = widget.addText(settings.lang === "ar" ? "تعذّر عرض اختباراتي" : "Couldn't load MyExams");
    t.font = api.Font.boldSystemFont(14);
    const s = widget.addText(
      settings.lang === "ar" ? "افتح الموقع وأنشئ الكود من جديد" : "Open the website and generate the script again",
    );
    s.font = api.Font.systemFont(11);
  }
  widget.url = meta.openUrl;
  if (api.config.runsInWidget) {
    api.Script.setWidget(widget);
  } else {
    const fam = meta.previewFamily;
    if (fam === "small") await widget.presentSmall();
    else if (fam === "large") await widget.presentLarge();
    else await widget.presentMedium();
  }
  api.Script.complete();
  return widget;
}
