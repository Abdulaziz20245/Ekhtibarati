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
  DAY_MS,
  FINALS_BG,
  FINALS_DONE,
  FINALS_GLOW,
  FINALS_SCALE,
  formatHoursMinutes,
  nextRefreshMs,
  pickExams,
  sanitizeSettings,
  TYPE_SCALE,
  validateDataset,
  type Dataset,
  type Family,
  type FinalsRow,
  type FinalsView,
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
  applyRelativeStyle(): void;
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
  backgroundImage: unknown;
  addAccessoryWidgetBackground: boolean;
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
interface SDrawContext {
  size: unknown;
  opaque: boolean;
  respectScreenScale: boolean;
  setFillColor(c: SColor): void;
  fillRect(r: unknown): void;
  fillEllipse(r: unknown): void;
  getImage(): unknown;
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
  Size: new (w: number, h: number) => unknown;
  Rect: new (x: number, y: number, w: number, h: number) => unknown;
  DrawContext: new () => SDrawContext;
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
  const F = ctx.api.Font;
  const align = function (t: SText) {
    if (ctx.rtl) t.rightAlignText();
    return t;
  };
  if (family === "accessoryCircular") w.addAccessoryWidgetBackground = true;
  if (!hero) {
    const msg = ctx.view.empty ? ctx.view.empty.title : "—";
    const t = w.addText(msg);
    t.font = F.semiboldSystemFont(12);
    t.minimumScaleFactor = 0.6;
    if (family === "accessoryCircular") t.centerAlignText();
    else align(t);
    return;
  }
  if (family === "accessoryInline") {
    const wd = hero.dateLabel.split(/[ ,]/)[0];
    const t = w.addText(hero.code + " · " + (hero.countdown && hero.countdown.kind === "timer" ? formatHoursMinutes(hero.startMs - ctx.nowMs, lang) : hero.timeLabel + " " + wd));
    t.font = F.semiboldSystemFont(12);
    return;
  }
  if (family === "accessoryCircular") {
    const days = Math.max(0, Math.floor((hero.startMs - ctx.nowMs) / DAY_MS));
    const n = w.addText(String(days));
    n.font = F.heavyRoundedSystemFont(20);
    n.minimumScaleFactor = 0.6;
    n.centerAlignText();
    const u = w.addText(lang === "ar" ? (days === 1 ? "يوم" : days <= 10 ? "أيام" : "يومًا") : days === 1 ? "day" : "days");
    u.font = F.semiboldSystemFont(9);
    u.centerAlignText();
    return;
  }
  const a = align(w.addText((lang === "ar" ? "القادم · " : "NEXT · ") + hero.code));
  a.font = F.heavySystemFont(13);
  a.lineLimit = 1;
  a.minimumScaleFactor = 0.7;
  if (hero.status === "started") {
    const b = align(w.addText(hero.bigLabel));
    b.font = F.semiboldRoundedSystemFont(13);
  } else {
    const d = w.addDate(new Date(hero.startMs));
    d.applyRelativeStyle();
    d.font = F.semiboldRoundedSystemFont(13);
    d.lineLimit = 1;
    align(d);
  }
  const c = align(w.addText(hero.dateLabel + " · " + hero.timeLabel));
  c.font = F.mediumSystemFont(11);
  c.textOpacity = 0.75;
  c.lineLimit = 1;
  c.minimumScaleFactor = 0.7;
}

/* ------------------------------------------------------------------ */
/* The "finals" design                                                */
/* ------------------------------------------------------------------ */

const FINALS_PIXELS = { small: [340, 340], medium: [720, 340], large: [720, 760] };

function fcolor(ctx: Ctx, hex: string, alpha?: number): SColor {
  return new ctx.api.Color(hex, alpha === undefined ? 1 : alpha);
}

function ftext(
  ctx: Ctx,
  parent: Parent,
  str: string,
  size: number,
  weight: Weight,
  rounded: boolean,
  hex: string,
  alpha?: number,
): SText {
  const t = parent.addText(str);
  const name = weight + (rounded ? "RoundedSystemFont" : "SystemFont");
  t.font = (ctx.api.Font[name] || ctx.api.Font.systemFont)(size);
  t.textColor = fcolor(ctx, hex, alpha);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}

/** One line aligned to the reading start. */
function fline(
  ctx: Ctx,
  parent: Parent,
  str: string,
  size: number,
  weight: Weight,
  rounded: boolean,
  hex: string,
  alpha?: number,
): SText {
  const row = hstack(parent);
  if (ctx.rtl) row.addSpacer();
  const t = ftext(ctx, row, str, size, weight, rounded, hex, alpha);
  if (ctx.rtl) t.rightAlignText();
  else row.addSpacer();
  return t;
}

function glowSpot(dc: SDrawContext, ctx: Ctx, hex: string, cx: number, cy: number, maxR: number, alpha: number): void {
  const steps = 16;
  for (let i = 0; i < steps; i++) {
    const r = maxR * (1 - i / steps);
    dc.setFillColor(fcolor(ctx, hex, alpha));
    dc.fillEllipse(new ctx.api.Rect(cx - r, cy - r, r * 2, r * 2));
  }
}

function finalsBackground(ctx: Ctx, w: SWidget, f: FinalsView, family: Family): void {
  w.backgroundColor = fcolor(ctx, FINALS_BG);
  try {
    const px = FINALS_PIXELS[family === "large" ? "large" : family === "medium" ? "medium" : "small"];
    const W = px[0];
    const H = px[1];
    const dc = new ctx.api.DrawContext();
    dc.size = new ctx.api.Size(W, H);
    dc.opaque = true;
    dc.respectScreenScale = false;
    dc.setFillColor(fcolor(ctx, FINALS_BG));
    dc.fillRect(new ctx.api.Rect(0, 0, W, H));
    const big = Math.max(W, H);
    // The glow sits behind the reading start: top left in English, top right in Arabic.
    glowSpot(dc, ctx, f.glow, ctx.rtl ? W * 0.88 : W * 0.12, H * 0.05, big * 0.75, 0.035);
    glowSpot(dc, ctx, FINALS_GLOW, ctx.rtl ? W * 0.02 : W * 0.98, H * 1.02, big * 0.6, 0.028);
    w.backgroundImage = dc.getImage();
  } catch (_e) {
    /* the plain color is enough */
  }
}

/** Segmented bar: white = done, the course color = next, faint = later. */
function progressBar(ctx: Ctx, parent: Parent, f: FinalsView, width: number, height: number): void {
  const n = f.segments.length;
  if (!n) return;
  const gap = n > 8 ? 2 : 4;
  const segW = Math.max(2, (width - gap * (n - 1)) / n);
  const row = parent.addStack();
  row.layoutHorizontally();
  row.spacing = gap;
  const list = ctx.rtl ? f.segments.slice().reverse() : f.segments;
  for (let i = 0; i < list.length; i++) {
    const seg = row.addStack();
    seg.size = new ctx.api.Size(segW, height);
    seg.cornerRadius = height / 2;
    const sg = list[i];
    seg.backgroundColor =
      sg.state === "done" ? fcolor(ctx, "#FFFFFF", 0.85) : sg.state === "next" ? fcolor(ctx, sg.color) : fcolor(ctx, "#FFFFFF", 0.14);
  }
}

function bigCountdownNode(ctx: Ctx, parent: Parent, f: FinalsView, k: "small" | "medium" | "large"): void {
  const big = f.big;
  if (!big) return;
  const row = hstack(parent);
  row.bottomAlignContent();
  if (ctx.rtl) row.addSpacer();
  if (big.kind === "timer") {
    // Under a day: a live timer that keeps ticking between refreshes.
    const d = row.addDate(new Date(big.targetMs));
    d.applyTimerStyle();
    d.font = ctx.api.Font.heavyRoundedSystemFont(FINALS_SCALE.timer[k]);
    d.textColor = fcolor(ctx, "#FFFFFF");
    d.lineLimit = 1;
    d.minimumScaleFactor = 0.5;
    if (ctx.rtl) d.rightAlignText();
  } else {
    const parts: Array<(s: SStack) => void> = [
      function (s) {
        ftext(ctx, s, big.value, FINALS_SCALE.big[k], "heavy", true, "#FFFFFF");
      },
      function (s) {
        s.addSpacer(5);
      },
      function (s) {
        const unit = s.addStack();
        unit.setPadding(0, 0, k === "large" ? 8 : 7, 0);
        ftext(ctx, unit, big.unit, FINALS_SCALE.unit, "semibold", true, "#FFFFFF", 0.6);
      },
    ];
    slots(ctx, row, parts);
  }
  if (!ctx.rtl) row.addSpacer();
}

function finalsAllDone(ctx: Ctx, parent: Parent, f: FinalsView, scale: number): void {
  const a = f.allDone;
  if (!a) return;
  fline(ctx, parent, a.tag, FINALS_SCALE.label * scale, "heavy", false, FINALS_DONE);
  parent.addSpacer(4);
  fline(ctx, parent, a.title, FINALS_SCALE.allDone * scale, "heavy", true, "#FFFFFF");
  fline(ctx, parent, a.subtitle, FINALS_SCALE.date * scale, "medium", false, "#FFFFFF", 0.6);
}

function finalsHero(ctx: Ctx, parent: Parent, f: FinalsView, k: "small" | "medium"): SStack {
  const col = vstack(parent);
  if (!f.next) {
    finalsAllDone(ctx, col, f, 1);
    col.addSpacer();
    return col;
  }
  const warn = k === "small" && f.warning;
  fline(ctx, col, warn ? f.warning! : f.label, FINALS_SCALE.label, "heavy", false, warn ? "#F59E0B" : f.next.color);
  col.addSpacer(2);
  fline(ctx, col, f.next.code + (f.next.missing ? " ⚠︎" : ""), FINALS_SCALE.code[k], "heavy", true, "#FFFFFF");
  if (f.nextSub) fline(ctx, col, f.nextSub, FINALS_SCALE.sub, "medium", false, "#FFFFFF", 0.6);
  col.addSpacer();
  bigCountdownNode(ctx, col, f, k);
  col.addSpacer(2);
  fline(ctx, col, f.next.dateLabel + " · " + f.next.timeLabel, FINALS_SCALE.date, "semibold", false, "#FFFFFF", 0.85);
  return col;
}

function finalsRowNode(ctx: Ctx, parent: Parent, r: FinalsRow, card: boolean): void {
  const row = hstack(parent);
  if (card) {
    row.backgroundColor = r.next ? fcolor(ctx, r.color, 0.18) : fcolor(ctx, "#FFFFFF", 0.06);
    row.cornerRadius = 12;
    row.setPadding(FINALS_SCALE.cardPad, 10, FINALS_SCALE.cardPad, 10);
  }
  const dim = r.done;
  const main = r.done ? 0.4 : 1;
  const sub = r.done ? 0.3 : 0.6;
  const second = card
    ? [r.title, r.location].filter(function (x) { return !!x; }).join(" · ") || r.shortDate + " · " + r.timeLabel
    : r.shortDate + " · " + r.timeLabel;
  slots(ctx, row, [
    function (s) {
      const bar = s.addStack();
      bar.size = new ctx.api.Size(4, 26);
      bar.cornerRadius = 2;
      bar.backgroundColor = dim ? fcolor(ctx, "#FFFFFF", 0.25) : fcolor(ctx, r.color);
    },
    function (s) {
      s.addSpacer(8);
    },
    function (s) {
      const col = vstack(s);
      const code = (r.done ? "✓ " : "") + r.code + (r.missing ? " ⚠︎" : "");
      fline(ctx, col, code, FINALS_SCALE.rowCode, "bold", true, "#FFFFFF", main);
      fline(ctx, col, second, FINALS_SCALE.rowMeta, "medium", false, "#FFFFFF", sub);
    },
    function (s) {
      if (card) s.addSpacer(8);
    },
    function (s) {
      if (!card) return;
      const right = vstack(s);
      const a = ftext(ctx, right, r.dateLabel, 12, "bold", true, "#FFFFFF", main);
      const b = ftext(ctx, right, r.timeLabel, FINALS_SCALE.rowMeta, "medium", false, "#FFFFFF", sub);
      if (ctx.rtl) {
        a.leftAlignText();
        b.leftAlignText();
      } else {
        a.rightAlignText();
        b.rightAlignText();
      }
    },
  ]);
}

function moreLine(ctx: Ctx, parent: Parent, f: FinalsView): void {
  if (f.moreCount <= 0) return;
  fline(ctx, parent, "+" + f.moreCount + " " + (ctx.view.lang === "ar" ? "أخرى" : "more"), FINALS_SCALE.rowMeta, "medium", false, "#FFFFFF", 0.6);
}

function renderFinals(ctx: Ctx, w: SWidget, f: FinalsView, family: Family): void {
  const P = FINALS_SCALE.padding;
  w.setPadding(P, P, P, P);
  finalsBackground(ctx, w, f, family);
  const v = ctx.view;
  if (v.empty) {
    w.addSpacer();
    fline(ctx, w, v.empty.title, 15, "bold", true, "#FFFFFF");
    w.addSpacer(3);
    fline(ctx, w, v.empty.subtitle, TYPE_SCALE.meta, "medium", false, "#FFFFFF", 0.6);
    w.addSpacer();
    return;
  }
  if (family === "small") {
    finalsHero(ctx, w, f, "small");
    w.addSpacer(8);
    progressBar(ctx, w, f, 130, FINALS_SCALE.bar);
    return;
  }
  if (family === "medium") {
    const body = hstack(w);
    body.topAlignContent();
    slots(ctx, body, [
      function (s) {
        finalsHero(ctx, s, f, "medium");
      },
      function (s) {
        s.addSpacer();
      },
      function (s) {
        const right = vstack(s);
        if (f.lastOne) {
          fline(ctx, right, f.lastOne.title, FINALS_SCALE.rowCode, "bold", true, "#FFFFFF");
          fline(ctx, right, f.lastOne.subtitle, FINALS_SCALE.sub, "medium", false, "#FFFFFF", 0.6);
        } else {
          for (let i = 0; i < f.rows.length; i++) {
            if (i > 0) right.addSpacer(FINALS_SCALE.rowGap);
            finalsRowNode(ctx, right, f.rows[i], false);
          }
          if (f.moreCount > 0) {
            right.addSpacer(4);
            moreLine(ctx, right, f);
          }
        }
        right.addSpacer();
        fline(ctx, right, f.warning || f.progressLabel, FINALS_SCALE.progress, "heavy", false, f.warning ? "#F59E0B" : "#FFFFFF", f.warning ? 1 : 0.6);
        right.addSpacer(4);
        progressBar(ctx, right, f, 130, 4);
      },
    ]);
    return;
  }
  // Large
  const head = hstack(w);
  slots(ctx, head, [
    function (s) {
      if (f.header) ftext(ctx, s, f.header, FINALS_SCALE.header, "heavy", false, "#FFFFFF", 0.6);
    },
    function (s) {
      s.addSpacer();
    },
    function (s) {
      ftext(ctx, s, f.warning || f.progressLabel, FINALS_SCALE.header, "semibold", true, f.warning ? "#F59E0B" : "#FFFFFF", f.warning ? 1 : 0.6);
    },
  ]);
  w.addSpacer(8);
  if (f.next) {
    const next = f.next;
    const top = hstack(w);
    top.bottomAlignContent();
    slots(ctx, top, [
      function (s) {
        const left = vstack(s);
        fline(ctx, left, f.label, FINALS_SCALE.header, "heavy", false, next.color);
        fline(ctx, left, next.code + (next.missing ? " ⚠︎" : ""), FINALS_SCALE.code.large, "heavy", true, "#FFFFFF");
        const meta = next.dateLabel + " · " + next.timeLabel + (next.location ? " · " + next.location : "");
        fline(ctx, left, meta, FINALS_SCALE.date, "semibold", false, "#FFFFFF", 0.85);
      },
      function (s) {
        s.addSpacer(8);
      },
      function (s) {
        const right = vstack(s);
        bigCountdownNode(ctx, right, f, "large");
      },
    ]);
  } else {
    finalsAllDone(ctx, w, f, 1.15);
  }
  w.addSpacer(FINALS_SCALE.barGapTop);
  progressBar(ctx, w, f, 300, FINALS_SCALE.bar);
  w.addSpacer(FINALS_SCALE.barGapBottom);
  for (let i = 0; i < f.rows.length; i++) {
    if (i > 0) w.addSpacer(FINALS_SCALE.cardGap);
    finalsRowNode(ctx, w, f.rows[i], true);
  }
  if (f.moreCount > 0) {
    w.addSpacer(1);
    moreLine(ctx, w, f);
  }
  w.addSpacer();
}

export function renderWidget(api: ScriptableAPI, view: View, nowMs: number): SWidget {
  const ctx: Ctx = { api: api, view: view, nowMs: nowMs, rtl: view.rtl };
  const w = new api.ListWidget();
  const family = view.family;
  if (family.indexOf("accessory") === 0) {
    accessory(ctx, w, family);
    return w;
  }
  if (view.finals) {
    renderFinals(ctx, w, view.finals, family);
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
