"use client";

import type { CSSProperties, ReactNode } from "react";
import {
  FIGURE_LINE,
  formatTimer,
  lineHeightFactor,
  TYPE_SCALE,
  type Appearance,
  type HeroView,
  type Palette,
  type RowView,
  type View,
  FINALS_SCALE,
} from "@/lib/widget/core";
import { FinalsBody, finalsBackground } from "./finals-preview";

/**
 * Renders the shared view model the same way the Scriptable runtime does
 * (src/lib/widget/runtime.ts): same structure, sizes, colors and order.
 * Keep the two in step when changing either one.
 */

export const WIDGET_SIZES = {
  small: { w: 158, h: 158 },
  medium: { w: 338, h: 158 },
  large: { w: 338, h: 354 },
} as const;

type Weight = "regular" | "medium" | "semibold" | "bold" | "heavy";
const WEIGHTS: Record<Weight, number> = {
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  heavy: 800,
};

interface Ctx {
  p: Palette;
  view: View;
  nowMs: number;
}

function T({
  ctx,
  color,
  weight,
  size,
  lines = 1,
  children,
  style,
  token,
}: {
  ctx: Ctx;
  color: keyof Palette;
  weight: Weight;
  size: number;
  lines?: number;
  children: ReactNode;
  style?: CSSProperties;
  token?: boolean;
}) {
  const clamp: CSSProperties =
    lines === 1
      ? { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }
      : {
          display: "-webkit-box",
          WebkitLineClamp: lines,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
        };
  return (
    <span
      className={token ? "ltr-token" : undefined}
      style={{
        color: ctx.p[color],
        fontWeight: WEIGHTS[weight],
        fontSize: size,
        lineHeight: lineHeightFactor(ctx.view.lang),
        minWidth: 0,
        ...clamp,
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

function Countdown({ ctx, row, size, weight }: { ctx: Ctx; row: RowView; size: number; weight: Weight }) {
  const cd = row.countdown;
  if (!cd) return null;
  if (cd.kind === "timer") {
    return (
      <T ctx={ctx} color="accent" weight={weight} size={size} token style={{ flex: "none" }}>
        {formatTimer(cd.targetMs, ctx.nowMs)}
      </T>
    );
  }
  return (
    <T
      ctx={ctx}
      color={row.status === "done" ? "muted" : "accent"}
      weight={weight}
      size={size}
      style={{ flex: "none" }}
    >
      {cd.text}
    </T>
  );
}

function Header({ ctx }: { ctx: Ctx }) {
  const v = ctx.view;
  if (!v.heading && !v.termLabel) return null;
  return (
    <>
      <Row>
        {v.heading ? (
          <T ctx={ctx} color="accent" weight="bold" size={TYPE_SCALE.heading}>
            {v.heading}
          </T>
        ) : null}
        <Flex />
        {v.termLabel ? (
          <T ctx={ctx} color="muted" weight="medium" size={TYPE_SCALE.meta} style={{ flex: "none" }}>
            {v.termLabel}
          </T>
        ) : null}
      </Row>
      <Gap h={v.density === "compact" ? 4 : 6} />
    </>
  );
}

function Footer({ ctx }: { ctx: Ctx }) {
  const v = ctx.view;
  const more = v.moreCount > 0 && v.moreVisible ? `+${v.moreCount} ${v.lang === "ar" ? "أخرى" : "more"}` : "";
  if (!v.footer && !more) return null;
  return (
    <>
      <Gap h={4} />
      <Row>
        {more ? (
          <T ctx={ctx} color="muted" weight="semibold" size={TYPE_SCALE.footer} style={{ flex: "none" }}>
            {more}
          </T>
        ) : null}
        <Flex />
        {v.footer ? (
          <T ctx={ctx} color={v.stale ? "warn" : "muted"} weight="medium" size={TYPE_SCALE.footer}>
            {v.footer}
          </T>
        ) : null}
      </Row>
    </>
  );
}

function Hero({ ctx, hero }: { ctx: Ctx; hero: HeroView }) {
  const fam = ctx.view.family === "large" ? "large" : ctx.view.family === "medium" ? "medium" : "small";
  const big = TYPE_SCALE.heroNumber[fam];
  const codeSize = TYPE_SCALE.heroCode[fam];
  let figure: ReactNode;
  if (hero.bigNumber !== null) {
    figure = (
      <>
        <T ctx={ctx} color="accent" weight="heavy" size={big} style={{ lineHeight: FIGURE_LINE, flex: "none" }} token>
          {hero.bigNumber}
        </T>
        <Gap w={5} />
        <T ctx={ctx} color="accent" weight="semibold" size={TYPE_SCALE.heroLabel} style={{ paddingBottom: 5 }}>
          {hero.bigLabel}
        </T>
      </>
    );
  } else if (hero.countdown && hero.countdown.kind === "timer") {
    figure = (
      <Col>
        <T ctx={ctx} color="accent" weight="semibold" size={TYPE_SCALE.heroLabel}>
          {hero.bigLabel}
        </T>
        <T ctx={ctx} color="accent" weight="heavy" size={Math.round(big * 0.62)} token>
          {formatTimer(hero.countdown.targetMs, ctx.nowMs)}
        </T>
      </Col>
    );
  } else {
    figure = (
      <T ctx={ctx} color="accent" weight="heavy" size={Math.round(big * 0.6)} style={{ lineHeight: 1.05 }}>
        {hero.bigLabel}
      </T>
    );
  }
  return (
    <Col>
      <Row style={{ alignItems: "flex-end" }}>
        {figure}
        <Flex />
      </Row>
      <Gap h={fam === "small" ? 2 : 4} />
      <T ctx={ctx} color="text" weight="bold" size={codeSize} token>
        {hero.code}
        {hero.missing ? " ⚠︎" : ""}
      </T>
      {hero.title ? (
        <T ctx={ctx} color="muted" weight="medium" size={TYPE_SCALE.meta} lines={fam === "large" ? 2 : 1}>
          {hero.title}
        </T>
      ) : null}
      <T ctx={ctx} color="muted" weight="medium" size={TYPE_SCALE.heroMeta}>
        {hero.dateLabel} · {hero.timeLabel}
      </T>
      {hero.location ? (
        <T ctx={ctx} color="muted" weight="regular" size={TYPE_SCALE.meta}>
          {hero.location}
        </T>
      ) : null}
    </Col>
  );
}

function ListRow({ ctx, row, compactMeta }: { ctx: Ctx; row: RowView; compactMeta: boolean }) {
  const meta = [row.dateLabel, row.timeLabel];
  if (!compactMeta && row.location) meta.push(row.location);
  return (
    <Col style={row.highlight ? { background: ctx.p.pill, borderRadius: 9, padding: "5px 8px" } : undefined}>
      <Row>
        <T
          ctx={ctx}
          color={row.status === "done" ? "muted" : "text"}
          weight="semibold"
          size={TYPE_SCALE.code}
          token
          style={row.status === "done" ? { opacity: 0.7 } : undefined}
        >
          {row.code}
          {row.missing ? " ⚠︎" : ""}
        </T>
        <Flex />
        <Countdown ctx={ctx} row={row} size={TYPE_SCALE.countdown} weight="semibold" />
      </Row>
      {row.title ? (
        <T ctx={ctx} color="muted" weight="medium" size={TYPE_SCALE.meta}>
          {row.title}
        </T>
      ) : null}
      <T ctx={ctx} color="muted" weight="regular" size={TYPE_SCALE.meta}>
        {meta.join(" · ")}
      </T>
    </Col>
  );
}

function SmallRow({ ctx, row }: { ctx: Ctx; row: RowView }) {
  return (
    <Col>
      <Row>
        <T ctx={ctx} color="text" weight="semibold" size={13} token>
          {row.code}
        </T>
        <Flex />
        <Countdown ctx={ctx} row={row} size={TYPE_SCALE.countdown} weight="semibold" />
      </Row>
      <T ctx={ctx} color="muted" weight="regular" size={TYPE_SCALE.meta}>
        {row.dateLabel} · {row.timeLabel}
      </T>
    </Col>
  );
}

function Rows({ ctx, rows }: { ctx: Ctx; rows: RowView[] }) {
  const gap = TYPE_SCALE.rowGap[ctx.view.density];
  return (
    <Col style={{ gap }}>
      {rows.map((r) => (
        <ListRow key={r.id} ctx={ctx} row={r} compactMeta={ctx.view.family !== "large"} />
      ))}
    </Col>
  );
}

function Timeline({ ctx }: { ctx: Ctx }) {
  const gap = TYPE_SCALE.rowGap[ctx.view.density];
  return (
    <Col style={{ gap: gap + 2 }}>
      {ctx.view.groups.map((g) => (
        <Col key={g.dayLabel}>
          <T ctx={ctx} color="accent" weight="bold" size={TYPE_SCALE.meta}>
            ● {g.dayLabel}
          </T>
          {g.rows.map((row) => (
            <Row
              key={row.id}
              style={{
                marginTop: 3,
                ...(row.highlight
                  ? {
                      background: ctx.p.pill,
                      borderRadius: 8,
                      padding: "3px 6px",
                    }
                  : {}),
              }}
            >
              <T ctx={ctx} color="muted" weight="medium" size={TYPE_SCALE.meta} style={{ flex: "none" }}>
                {row.timeLabel}
              </T>
              <Gap w={8} />
              <T ctx={ctx} color="text" weight="semibold" size={13} token style={{ flex: "none" }}>
                {row.code}
                {row.missing ? " ⚠︎" : ""}
              </T>
              {row.title ? (
                <>
                  <Gap w={6} />
                  <T ctx={ctx} color="muted" weight="regular" size={TYPE_SCALE.meta}>
                    {row.title}
                  </T>
                </>
              ) : null}
              <Flex />
              <Countdown ctx={ctx} row={row} size={TYPE_SCALE.countdown} weight="semibold" />
            </Row>
          ))}
        </Col>
      ))}
    </Col>
  );
}

function Body({ ctx }: { ctx: Ctx }) {
  const v = ctx.view;
  if (v.empty) {
    return (
      <>
        <Flex />
        <T ctx={ctx} color="text" weight="bold" size={15} lines={2}>
          {v.empty.title}
        </T>
        <Gap h={3} />
        <T ctx={ctx} color="muted" weight="medium" size={TYPE_SCALE.meta} lines={2}>
          {v.empty.subtitle}
        </T>
        <Flex />
      </>
    );
  }
  let content: ReactNode;
  if (v.layout === "countdown" && v.hero) {
    if (v.family === "medium" && v.rows.length > 0) {
      const gap = TYPE_SCALE.rowGap[v.density];
      content = (
        <Row style={{ alignItems: "flex-start", gap: 14 }}>
          <Col style={{ flex: "1 1 0" }}>
            <Hero ctx={ctx} hero={v.hero} />
          </Col>
          <Col style={{ flex: "1 1 0", gap }}>
            {v.rows.map((r) => (
              <SmallRow key={r.id} ctx={ctx} row={r} />
            ))}
          </Col>
        </Row>
      );
    } else {
      content = (
        <>
          <Hero ctx={ctx} hero={v.hero} />
          {v.rows.length > 0 ? (
            <>
              <Gap h={10} />
              <Rows ctx={ctx} rows={v.rows} />
            </>
          ) : null}
        </>
      );
    }
  } else if (v.layout === "timeline") {
    content = <Timeline ctx={ctx} />;
  } else {
    content = <Rows ctx={ctx} rows={v.rows} />;
  }
  return (
    <>
      {content}
      <Flex />
    </>
  );
}

export function WidgetPreview({
  view,
  appearance,
  nowMs,
  size,
  label,
}: {
  view: View;
  appearance: Appearance;
  nowMs: number;
  size: keyof typeof WIDGET_SIZES;
  label: string;
}) {
  const fixed = view.theme === "system" ? appearance : view.theme;
  const p = fixed === "dark" ? view.palettes.dark : view.palettes.light;
  const ctx: Ctx = { p, view, nowMs };
  const dims = WIDGET_SIZES[size];
  const shadow = "0 10px 30px -12px rgba(0,0,0,0.35), 0 0 0 0.5px rgba(0,0,0,0.08)";
  if (view.finals) {
    return (
      <div
        role="img"
        aria-label={label}
        dir={view.rtl ? "rtl" : "ltr"}
        lang={view.lang}
        data-design="finals"
        className="widget-font-system"
        style={{
          width: dims.w,
          height: dims.h,
          padding: FINALS_SCALE.padding,
          borderRadius: 22,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          background: finalsBackground(view.finals, view.rtl, dims.w, dims.h),
          boxShadow: shadow,
          flex: "none",
          textAlign: "start",
          colorScheme: "dark",
        }}
      >
        <FinalsBody view={view} nowMs={nowMs} />
      </div>
    );
  }
  const pad = TYPE_SCALE.padding[view.density];
  return (
    <div
      role="img"
      aria-label={label}
      dir={view.rtl ? "rtl" : "ltr"}
      lang={view.lang}
      className={view.font === "rounded" ? "widget-font-rounded" : "widget-font-system"}
      style={{
        width: dims.w,
        height: dims.h,
        padding: pad,
        borderRadius: 22,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        background: view.gradient && view.theme !== "system" ? `linear-gradient(135deg, ${p.bg}, ${p.bg2})` : p.bg,
        boxShadow: shadow,
        flex: "none",
        textAlign: "start",
      }}
    >
      <Header ctx={ctx} />
      <Body ctx={ctx} />
      <Footer ctx={ctx} />
    </div>
  );
}
