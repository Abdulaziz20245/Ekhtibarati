/**
 * A small in-memory stand-in for Scriptable's widget API. It records the
 * element tree so tests can assert what a generated script renders, and lets
 * tests control the network, the file system and the widget family.
 */
export interface Node {
  type: "widget" | "stack" | "text" | "date" | "spacer";
  text?: string;
  date?: Date;
  style?: string;
  layout?: "h" | "v";
  children: Node[];
  props: Record<string, unknown>;
}

function makeContainer(type: "widget" | "stack"): Node & Record<string, unknown> {
  const node: Node & Record<string, unknown> = { type, children: [], props: {}, layout: "h" };
  const addLeaf = (leaf: Node) => {
    node.children.push(leaf);
    return leaf;
  };
  const textLike = (leaf: Node) =>
    Object.assign(leaf, {
      leftAlignText() { leaf.props.align = "left"; },
      rightAlignText() { leaf.props.align = "right"; },
      centerAlignText() { leaf.props.align = "center"; },
      applyTimerStyle() { leaf.style = "timer"; },
      applyRelativeStyle() { leaf.style = "relative"; },
    });
  Object.assign(node, {
    addText(text: string) { return textLike(addLeaf({ type: "text", text, children: [], props: {} })); },
    addDate(date: Date) { return textLike(addLeaf({ type: "date", date, children: [], props: {} })); },
    addSpacer(len?: number | null) { return addLeaf({ type: "spacer", children: [], props: { len: len ?? null } }); },
    addStack() { const s = makeContainer("stack"); node.children.push(s); return s; },
    layoutHorizontally() { node.layout = "h"; },
    layoutVertically() { node.layout = "v"; },
    centerAlignContent() {}, topAlignContent() {}, bottomAlignContent() {},
    setPadding(...p: number[]) { node.props.padding = p; },
    presentSmall: async () => { node.props.presented = "small"; },
    presentMedium: async () => { node.props.presented = "medium"; },
    presentLarge: async () => { node.props.presented = "large"; },
  });
  return node;
}

export function texts(node: Node): string[] {
  const out: string[] = [];
  const walk = (n: Node) => {
    if (n.type === "text" && n.text !== undefined) out.push(n.text);
    if (n.type === "date") out.push(`[timer ${n.date?.toISOString()}]`);
    n.children.forEach(walk);
  };
  walk(node);
  return out;
}

export interface MockOptions {
  family?: string | null;
  runsInWidget?: boolean;
  network?: (url: string) => Promise<unknown>;
  files?: Map<string, string>;
}

export function createScriptableMock(opts: MockOptions = {}) {
  const files = opts.files ?? new Map<string, string>();
  const requests: string[] = [];
  let widgetSet: Node | null = null;
  let completed = false;
  class Color {
    constructor(public hex: string, public alpha = 1) {}
    static dynamic(light: Color, dark: Color) { return { light, dark }; }
  }
  const fontFactory = (name: string) => (size: number) => ({ name, size });
  const Font = new Proxy({} as Record<string, (size: number) => unknown>, {
    get: (_t, prop: string) => fontFactory(prop),
  });
  class LinearGradient { colors: unknown[] = []; locations: number[] = []; startPoint: unknown; endPoint: unknown; }
  class Point { constructor(public x: number, public y: number) {} }
  class Size { constructor(public w: number, public h: number) {} }
  class Rect { constructor(public x: number, public y: number, public w: number, public h: number) {} }
  class DrawContext {
    size: unknown; opaque = false; respectScreenScale = true; ops = 0;
    setFillColor() { this.ops++; }
    fillRect() { this.ops++; }
    fillEllipse() { this.ops++; }
    getImage() { return { image: true, ops: this.ops }; }
  }
  class Request {
    timeoutInterval = 60;
    headers: Record<string, string> = {};
    response: { statusCode: number } | null = null;
    constructor(public url: string) {}
    async loadJSON() {
      requests.push(this.url);
      if (!opts.network) throw new Error("The Internet connection appears to be offline.");
      const body = await opts.network(this.url);
      this.response = { statusCode: 200 };
      return body;
    }
  }
  const fm = {
    documentsDirectory: () => "/docs",
    joinPath: (a: string, b: string) => `${a}/${b}`,
    fileExists: (p: string) => files.has(p),
    readString: (p: string) => {
      const v = files.get(p);
      if (v === undefined) throw new Error("No such file");
      return v;
    },
    writeString: (p: string, s: string) => void files.set(p, s),
    remove: (p: string) => void files.delete(p),
  };
  const api = {
    ListWidget: function ListWidget() { return makeContainer("widget"); },
    Color,
    Font,
    LinearGradient,
    Point,
    Size,
    Rect,
    DrawContext,
    Request,
    FileManager: { local: () => fm },
    Script: {
      setWidget: (w: Node) => { widgetSet = w; },
      complete: () => { completed = true; },
    },
    config: { runsInWidget: opts.runsInWidget ?? true, widgetFamily: opts.family ?? "medium" },
  };
  return {
    api,
    files,
    requests,
    get widget() { return widgetSet; },
    get completed() { return completed; },
  };
}

/** Runs a generated script as Scriptable would: top-level await inside an async function, with globals injected. */
export async function runGeneratedScript(source: string, api: ReturnType<typeof createScriptableMock>["api"]) {
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
    ...args: string[]
  ) => (...a: unknown[]) => Promise<unknown>;
  const names = Object.keys(api);
  const fn = new AsyncFunction(...names, source);
  return fn(...names.map((n) => (api as Record<string, unknown>)[n]));
}
