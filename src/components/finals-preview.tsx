"use client";

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import {
  FIGURE_LINE,
  FINALS_BG,
  FINALS_DONE,
  FINALS_GLOW,
  FINALS_SCALE,
  TYPE_SCALE,
  formatTimer,
  lineHeightFactor,
  type FinalsRow,
  type FinalsView,
  type View,
} from "@/lib/widget/core";

/**
 * The "finals" design, drawn the same way as renderFinals in
 * src/lib/widget/runtime.ts: same structure, sizes, colors and order.
 * Keep the two in step when changing either one.
 */

type Weight = "medium" | "semibold" | "bold" | "heavy";
const WEIGHTS: Record<Weight, number> = {
  medium: 500,
  semibold: 600,
  bold: 700,
  heavy: 800,
};
const WARN = "#F59E0B";
type K = "small" | "medium" | "large";

interface Ctx {
  view: View;
  f: FinalsView;
  nowMs: number;
}

export function rgba(hex: string, alpha = 1): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, "$1$1") : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function T({
  ctx,
  size,
  weight,
  color = "#FFFFFF",
  alpha = 1,
  rounded,
  token,
  children,
  style,
}: {
  ctx: Ctx;
  size: number;
  weight: Weight;
  color?: string;
  alpha?: number;
  rounded?: boolean;
  token?: boolean;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const cls = [rounded ? "widget-font-rounded" : "", token ? "ltr-token" : ""].filter(Boolean).join(" ");
  const ref = useRef<HTMLSpanElement>(null);
  // Like Scriptable's minimumScaleFactor 0.6: shrink a line that doesn't fit before cutting it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || style?.whiteSpace === "normal") return;
    const fit = () => {
      let px = size;
      el.style.fontSize = px + "px";
      // Text width doesn't scale exactly with font size, so shrink in a few steps.
      for (let i = 0; i < 4 && px > size * 0.6 && el.scrollWidth > el.clientWidth; i++) {
        px = Math.max(size * 0.6, px * (el.clientWidth / el.scrollWidth) * 0.98);
        el.style.fontSize = px + "px";
      }
    };
    fit();
    // Web fonts can finish loading after the first layout and make the text wider.
    let live = true;
    document.fonts?.ready.then(() => {
      if (live) fit();
    });
    return () => {
      live = false;
    };
  });
  return (
    <span
      ref={ref}
      className={cls || undefined}
      style={{
        color: rgba(color, alpha),
        fontWeight: WEIGHTS[weight],
        fontSize: size,
        lineHeight: lineHeightFactor(ctx.view.lang),
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        minWidth: 0,
        ...style,
      }}
    >
      {children}
    </span>
  );
}

const Row = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <div style={{ display: "flex", alignItems: "center", minWidth: 0, ...style }}>{children}</div>
);
const Col = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <div style={{ display: "flex", flexDirection: "column", minWidth: 0, ...style }}>{children}</div>
);
const Flex = () => <div style={{ flex: "1 1 0", minWidth: 0, minHeight: 0 }} />;
const Gap = ({ h = 0, w = 0 }: { h?: number; w?: number }) => <div style={{ flex: "none", height: h, width: w }} />;

/** The same glows the runtime paints with DrawContext: stacked translucent discs, as radial gradients. */
export function finalsBackground(f: FinalsView, rtl: boolean, w: number, h: number): string {
  const big = Math.max(w, h);
  // 16 discs, each adding a little alpha: strongest in the middle, gone at the edge.
  const glow = (hex: string, x: number, y: number, r: number, step: number) => {
    const at = (t: number) => rgba(hex, +(1 - Math.pow(1 - step, 16 * (1 - t))).toFixed(3));
    return `radial-gradient(circle ${Math.round(r)}px at ${x}% ${y}%, ${at(0)} 0%, ${at(0.5)} 50%, ${at(0.8)} 80%, ${rgba(hex, 0)} 100%)`;
  };
  return [
    glow(f.glow, rtl ? 88 : 12, 5, big * 0.75, 0.035),
    glow(FINALS_GLOW, rtl ? 2 : 98, 102, big * 0.6, 0.028),
    FINALS_BG,
  ].join(", ");
}

function ProgressBar({ f, height, width }: { f: FinalsView; height: number; width?: number }) {
  const n = f.segments.length;
  if (!n) return null;
  return (
    <div style={{ display: "flex", gap: n > 8 ? 2 : 4, width, flex: "none" }}>
      {f.segments.map((s, i) => (
        <div
          key={i}
          data-state={s.state}
          style={{
            flex: "1 1 0",
            minWidth: 2,
            height,
            borderRadius: height / 2,
            background:
              s.state === "done" ? rgba("#FFFFFF", 0.85) : s.state === "next" ? s.color : rgba("#FFFFFF", 0.14),
          }}
        />
      ))}
    </div>
  );
}

function BigCountdown({ ctx, k }: { ctx: Ctx; k: K }) {
  const big = ctx.f.big;
  if (!big) return null;
  if (big.kind === "timer") {
    return (
      <T ctx={ctx} size={FINALS_SCALE.timer[k]} weight="heavy" rounded token style={{ lineHeight: FIGURE_LINE }}>
        {formatTimer(big.targetMs, ctx.nowMs)}
      </T>
    );
  }
  return (
    <Row style={{ alignItems: "flex-end" }}>
      <T ctx={ctx} size={FINALS_SCALE.big[k]} weight="heavy" rounded style={{ lineHeight: FIGURE_LINE, flex: "none" }}>
        {big.value}
      </T>
      <Gap w={5} />
      <T
        ctx={ctx}
        size={FINALS_SCALE.unit}
        weight="semibold"
        rounded
        alpha={0.6}
        style={{ paddingBottom: k === "large" ? 8 : 7 }}
      >
        {big.unit}
      </T>
    </Row>
  );
}

function AllDone({ ctx, scale }: { ctx: Ctx; scale: number }) {
  const a = ctx.f.allDone;
  if (!a) return null;
  return (
    <Col>
      <T ctx={ctx} size={FINALS_SCALE.label * scale} weight="heavy" color={FINALS_DONE}>
        {a.tag}
      </T>
      <Gap h={4} />
      <T ctx={ctx} size={FINALS_SCALE.allDone * scale} weight="heavy" rounded>
        {a.title}
      </T>
      <T ctx={ctx} size={FINALS_SCALE.date * scale} weight="medium" alpha={0.6}>
        {a.subtitle}
      </T>
    </Col>
  );
}

function Hero({ ctx, k }: { ctx: Ctx; k: "small" | "medium" }) {
  const f = ctx.f;
  const next = f.next;
  if (!next) {
    return (
      <Col style={{ flex: "1 1 0" }}>
        <AllDone ctx={ctx} scale={1} />
        <Flex />
      </Col>
    );
  }
  const warn = k === "small" && f.warning;
  return (
    <Col style={{ flex: "1 1 0" }}>
      <T
        ctx={ctx}
        size={FINALS_SCALE.label}
        weight="heavy"
        color={warn ? WARN : next.color}
        style={{ letterSpacing: 0.4 }}
      >
        {warn ? f.warning : f.label}
      </T>
      <Gap h={2} />
      <T ctx={ctx} size={FINALS_SCALE.code[k]} weight="heavy" rounded token>
        {next.code}
        {next.missing ? " ⚠︎" : ""}
      </T>
      {f.nextSub ? (
        <T ctx={ctx} size={FINALS_SCALE.sub} weight="medium" alpha={0.6}>
          {f.nextSub}
        </T>
      ) : null}
      <Flex />
      <BigCountdown ctx={ctx} k={k} />
      <Gap h={2} />
      <T ctx={ctx} size={FINALS_SCALE.date} weight="semibold" alpha={0.85}>
        {next.dateLabel} · {next.timeLabel}
      </T>
    </Col>
  );
}

function ExamRow({ ctx, r, card }: { ctx: Ctx; r: FinalsRow; card: boolean }) {
  const main = r.done ? 0.4 : 1;
  const sub = r.done ? 0.3 : 0.6;
  const second = card
    ? [r.title, r.location].filter(Boolean).join(" · ") || `${r.shortDate} · ${r.timeLabel}`
    : `${r.shortDate} · ${r.timeLabel}`;
  return (
    <Row
      style={
        card
          ? {
              background: r.next ? rgba(r.color, 0.18) : rgba("#FFFFFF", 0.06),
              borderRadius: 12,
              padding: `${FINALS_SCALE.cardPad}px 10px`,
            }
          : undefined
      }
    >
      <div
        style={{
          flex: "none",
          width: 4,
          height: 26,
          borderRadius: 2,
          background: r.done ? rgba("#FFFFFF", 0.25) : r.color,
        }}
      />
      <Gap w={8} />
      <Col style={{ flex: "1 1 0" }}>
        <T ctx={ctx} size={FINALS_SCALE.rowCode} weight="bold" rounded alpha={main}>
          {r.done ? "✓ " : ""}
          <span className="ltr-token">{r.code}</span>
          {r.missing ? " ⚠︎" : ""}
        </T>
        <T ctx={ctx} size={FINALS_SCALE.rowMeta} weight="medium" alpha={sub}>
          {second}
        </T>
      </Col>
      {card ? (
        <>
          <Gap w={8} />
          <Col style={{ flex: "none", alignItems: "flex-end" }}>
            <T ctx={ctx} size={12} weight="bold" rounded alpha={main}>
              {r.dateLabel}
            </T>
            <T ctx={ctx} size={FINALS_SCALE.rowMeta} weight="medium" alpha={sub}>
              {r.timeLabel}
            </T>
          </Col>
        </>
      ) : null}
    </Row>
  );
}

function More({ ctx }: { ctx: Ctx }) {
  if (ctx.f.moreCount <= 0) return null;
  return (
    <T ctx={ctx} size={FINALS_SCALE.rowMeta} weight="medium" alpha={0.6}>
      +{ctx.f.moreCount} {ctx.view.lang === "ar" ? "أخرى" : "more"}
    </T>
  );
}

function Status({ ctx, size, weight }: { ctx: Ctx; size: number; weight: Weight }) {
  const f = ctx.f;
  return (
    <T
      ctx={ctx}
      size={size}
      weight={weight}
      color={f.warning ? WARN : "#FFFFFF"}
      alpha={f.warning ? 1 : 0.6}
      style={{ flex: "none" }}
    >
      {f.warning || f.progressLabel}
    </T>
  );
}

export function FinalsBody({ view, nowMs }: { view: View; nowMs: number }) {
  const f = view.finals!;
  const ctx: Ctx = { view, f, nowMs };
  if (view.empty) {
    return (
      <>
        <Flex />
        <T ctx={ctx} size={15} weight="bold" rounded style={{ whiteSpace: "normal" }}>
          {view.empty.title}
        </T>
        <Gap h={3} />
        <T ctx={ctx} size={TYPE_SCALE.meta} weight="medium" alpha={0.6} style={{ whiteSpace: "normal" }}>
          {view.empty.subtitle}
        </T>
        <Flex />
      </>
    );
  }
  if (view.family === "small") {
    return (
      <>
        <Hero ctx={ctx} k="small" />
        <Gap h={8} />
        <ProgressBar f={f} height={FINALS_SCALE.bar} />
      </>
    );
  }
  if (view.family === "medium") {
    return (
      <Row style={{ alignItems: "stretch", flex: "1 1 0", gap: 12 }}>
        <Hero ctx={ctx} k="medium" />
        <Col style={{ width: 130, flex: "none" }}>
          {f.lastOne ? (
            <>
              <T ctx={ctx} size={FINALS_SCALE.rowCode} weight="bold" rounded>
                {f.lastOne.title}
              </T>
              <T ctx={ctx} size={FINALS_SCALE.sub} weight="medium" alpha={0.6}>
                {f.lastOne.subtitle}
              </T>
            </>
          ) : (
            <Col style={{ gap: FINALS_SCALE.rowGap }}>
              {f.rows.map((r) => (
                <ExamRow key={r.id} ctx={ctx} r={r} card={false} />
              ))}
              {f.moreCount > 0 ? (
                <div style={{ marginTop: 4 - FINALS_SCALE.rowGap }}>
                  <More ctx={ctx} />
                </div>
              ) : null}
            </Col>
          )}
          <Flex />
          <Status ctx={ctx} size={FINALS_SCALE.progress} weight="heavy" />
          <Gap h={4} />
          <ProgressBar f={f} height={4} />
        </Col>
      </Row>
    );
  }
  const next = f.next;
  return (
    <>
      <Row>
        {f.header ? (
          <T ctx={ctx} size={FINALS_SCALE.header} weight="heavy" alpha={0.6} style={{ letterSpacing: 0.4 }}>
            {f.header}
          </T>
        ) : null}
        <Flex />
        <Status ctx={ctx} size={FINALS_SCALE.header} weight="semibold" />
      </Row>
      <Gap h={8} />
      {next ? (
        <Row style={{ alignItems: "flex-end" }}>
          <Col style={{ flex: "1 1 0" }}>
            <T ctx={ctx} size={FINALS_SCALE.header} weight="heavy" color={next.color} style={{ letterSpacing: 0.4 }}>
              {f.label}
            </T>
            <T ctx={ctx} size={FINALS_SCALE.code.large} weight="heavy" rounded token>
              {next.code}
              {next.missing ? " ⚠︎" : ""}
            </T>
            <T ctx={ctx} size={FINALS_SCALE.date} weight="semibold" alpha={0.85}>
              {next.dateLabel} · {next.timeLabel}
              {next.location ? ` · ${next.location}` : ""}
            </T>
          </Col>
          <Gap w={8} />
          <div style={{ flex: "none" }}>
            <BigCountdown ctx={ctx} k="large" />
          </div>
        </Row>
      ) : (
        <AllDone ctx={ctx} scale={1.15} />
      )}
      <Gap h={FINALS_SCALE.barGapTop} />
      <ProgressBar f={f} height={FINALS_SCALE.bar} />
      <Gap h={FINALS_SCALE.barGapBottom} />
      <Col style={{ gap: FINALS_SCALE.cardGap }}>
        {f.rows.map((r) => (
          <ExamRow key={r.id} ctx={ctx} r={r} card />
        ))}
      </Col>
      {f.moreCount > 0 ? (
        <>
          <Gap h={1} />
          <More ctx={ctx} />
        </>
      ) : null}
      <Flex />
    </>
  );
}
