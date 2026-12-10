import { readFileSync } from "node:fs";
import { describe, expect, it, vi, afterEach } from "vitest";
import { buildSources, renderGenerated } from "../../scripts/gen-widget-core.mjs";
import { DEFAULT_SETTINGS, sanitizeSettings, type Dataset, type WidgetSettings } from "@/lib/widget/core";
import { generateScript, toJsLiteral } from "@/lib/widget/script";
import { createScriptableMock, runGeneratedScript, texts, type Node } from "./scriptable-mock";
import { riyadh, termDataset } from "./fixtures";

const data = termDataset();
const IDS = ["ICS321", "SWE363", "COE292"];

function script(over: Partial<WidgetSettings> = {}, dataset: Dataset = data, ids = IDS) {
  return generateScript({
    settings: sanitizeSettings({ ...DEFAULT_SETTINGS, ...over }),
    dataset,
    ids,
    rooms: { ICS321: 1 },
    siteUrl: "https://myexams.example.app",
    previewFamily: "medium",
    now: new Date("2026-12-09T20:00:00Z"),
  });
}

afterEach(() => vi.useRealTimers());

describe("generated Scriptable script", () => {
  it("is in sync with the widget core and runtime sources", () => {
    const committed = readFileSync("src/lib/widget/core.generated.ts", "utf8");
    expect(committed).toBe(renderGenerated(buildSources()));
  });

  it("is syntactically valid JavaScript and embeds only the selected exams", () => {
    const src = script();
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    expect(() => new AsyncFunction(src)).not.toThrow();
    expect(src).toContain('"ICS321"');
    expect(src).not.toContain('"ACCT110"');
    expect(src.length).toBeLessThan(80_000);
  });

  it("only uses documented Scriptable APIs", () => {
    const src = script();
    const used = new Set([...src.matchAll(/\bapi\.([A-Za-z]+)/g)].map((m) => m[1]));
    expect([...used].sort()).toEqual(
      ["Color", "DrawContext", "FileManager", "Font", "LinearGradient", "ListWidget", "Point", "Rect", "Request", "Script", "Size", "config"].sort(),
    );
    expect(src).not.toMatch(/\b(eval|Function\(|importModule|WebView|document\.|window\.)/);
  });

  it("cannot be broken out of by hostile data or settings", () => {
    const evil = '"); globalThis.pwned = true; (" </script>';
    const hostile: Dataset = { ...data, termLabel: evil.slice(0, 40), exams: [["ICS321", "ICS 321", evil, "2026-12-24", "19:00", evil]] };
    const src = script({ heading: evil }, hostile, ["ICS321"]);
    expect(src).not.toContain(" ");
    const literal = toJsLiteral({ evil });
    expect(JSON.parse(literal).evil).toBe(evil);
    (globalThis as Record<string, unknown>).pwned = false;
    const mock = createScriptableMock({ family: "large" });
    return runGeneratedScript(src, mock.api).then(() => {
      expect((globalThis as Record<string, unknown>).pwned).toBe(false);
      expect(texts(mock.widget!).join("|")).toContain("ICS 321");
    });
  });

  it("renders every size and layout in both languages without crashing", async () => {
    vi.useFakeTimers({ now: riyadh("2026-12-12T21:00:00"), toFake: ["Date"] });
    for (const family of ["small", "medium", "large", "accessoryRectangular", "accessoryInline", "accessoryCircular"])
      for (const layout of ["finals", "countdown", "list", "timeline"] as const)
        for (const lang of ["ar", "en"] as const) {
          const mock = createScriptableMock({ family });
          await runGeneratedScript(script({ layout, lang, showTitle: true, showTerm: true }), mock.api);
          expect(mock.widget, `${family}/${layout}/${lang}`).not.toBeNull();
          expect(mock.completed).toBe(true);
          const t = texts(mock.widget!).join("|");
          // The round lock-screen widget only has room for the day count.
          if (family !== "accessoryCircular") expect(t).toContain("COE 292");
          expect(t).not.toContain("تعذّر");
          expect(t).not.toContain("Couldn't load");
        }
  });

  it("works offline on first run using the embedded data", async () => {
    vi.useFakeTimers({ now: riyadh("2026-12-12T21:00:00"), toFake: ["Date"] });
    const mock = createScriptableMock({ family: "medium" });
    await runGeneratedScript(script({ layout: "list", lang: "en" }), mock.api);
    expect(mock.requests).toEqual(["https://myexams.example.app/api/exams/202610"]);
    const t = texts(mock.widget!);
    expect(t).toContain("COE 292");
    expect(t.join("|")).toContain("Tue, Dec 15");
    expect(mock.files.size).toBe(0);
  });

  it("syncs from the site, caches the result, and reuses the cache without network", async () => {
    vi.useFakeTimers({ now: riyadh("2026-12-12T21:00:00"), toFake: ["Date"] });
    // The official schedule moved COE 292 by a day after the script was generated.
    const updated: Dataset = {
      ...data,
      source: "live",
      fetchedAt: "2026-12-12T17:00:00.000Z",
      exams: data.exams.map((e) => (e[0] === "COE292" ? [e[0], e[1], e[2], "2026-12-16", e[4], e[5]] : e)),
    };
    const files = new Map<string, string>();
    const online = createScriptableMock({ family: "large", files, network: async () => updated });
    await runGeneratedScript(script({ layout: "list", lang: "en" }), online.api);
    expect(texts(online.widget!).join("|")).toContain("Wed, Dec 16");
    expect(files.has("/docs/myexams-202610.json")).toBe(true);

    const offline = createScriptableMock({ family: "large", files });
    await runGeneratedScript(script({ layout: "list", lang: "en" }), offline.api);
    expect(offline.requests).toHaveLength(0);
    expect(texts(offline.widget!).join("|")).toContain("Wed, Dec 16");
  });

  it("discards a corrupted cache file and still renders", async () => {
    const files = new Map([["/docs/myexams-202610.json", "{not json"]]);
    const mock = createScriptableMock({ family: "small", files });
    await runGeneratedScript(script(), mock.api);
    expect(files.has("/docs/myexams-202610.json")).toBe(false);
    expect(texts(mock.widget!).length).toBeGreaterThan(0);
  });

  it("ignores invalid data from the network", async () => {
    vi.useFakeTimers({ now: riyadh("2026-12-12T21:00:00"), toFake: ["Date"] });
    const mock = createScriptableMock({ family: "small", network: async () => ({ v: 1, term: "202610", exams: "nope" }) });
    await runGeneratedScript(script({ lang: "en" }), mock.api);
    expect(texts(mock.widget!)).toContain("COE 292");
    expect(mock.files.size).toBe(0);
  });

  it("warns when it has not been able to update for days", async () => {
    vi.useFakeTimers({ now: riyadh("2026-12-15T21:00:00"), toFake: ["Date"] });
    const mock = createScriptableMock({ family: "large" });
    await runGeneratedScript(script({ layout: "list", lang: "en" }), mock.api);
    expect(texts(mock.widget!).join("|")).toMatch(/Not updated · Dec 9/);
  });

  it("uses a live timer on exam day and schedules a refresh at exam time", async () => {
    vi.useFakeTimers({ now: riyadh("2026-12-15T05:00:00"), toFake: ["Date"] });
    const mock = createScriptableMock({ family: "small" });
    await runGeneratedScript(script({ lang: "en" }), mock.api);
    const w = mock.widget as Node & { refreshAfterDate: Date };
    expect(texts(w).join("|")).toContain("[timer 2026-12-15T05:00:00.000Z]");
    expect(w.refreshAfterDate.toISOString()).toBe("2026-12-15T05:00:00.000Z");
  });

  it("previews in the app at the designed size instead of setting a widget", async () => {
    const mock = createScriptableMock({ family: null, runsInWidget: false });
    const w = (await runGeneratedScript(script(), mock.api)) as unknown;
    expect(mock.widget).toBeNull();
    expect(mock.completed).toBe(true);
    void w;
  });
});
