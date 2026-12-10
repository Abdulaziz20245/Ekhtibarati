"use client";

import { Moon, Sun } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { MessageKey } from "@/lib/i18n/messages";
import type { PreviewSize } from "@/lib/prefs/storage";
import type { Appearance, View } from "@/lib/widget/core";
import { useI18n } from "./i18n";
import { WIDGET_SIZES, WidgetPreview } from "./widget-preview";

interface Props {
  view: View | null;
  nowMs: number | null;
  size: PreviewSize;
  appearance: Appearance;
  onAppearance: (a: Appearance) => void;
  /** Caps the rendered height (used by the compact sticky preview on phones). */
  maxHeight?: number;
  compact?: boolean;
}

/** Scales the widget down to fit narrow containers, never up. */
function useFitScale(w: number, h: number, maxHeight?: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const avail = el.clientWidth;
      let s = Math.min(1, avail / w);
      if (maxHeight) s = Math.min(s, maxHeight / h);
      setScale(Math.max(0.3, s));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w, h, maxHeight]);
  return { ref, scale };
}

export function PreviewPanel({ view, nowMs, size, appearance, onAppearance, maxHeight, compact }: Props) {
  const { t } = useI18n();
  const dims = WIDGET_SIZES[size];
  const { ref, scale } = useFitScale(dims.w, dims.h, maxHeight);
  const showAppearanceToggle = view !== null && view.theme === "system";
  const effective: Appearance = view && view.theme !== "system" ? view.theme : appearance;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl ${compact ? "flex items-center gap-2 p-2.5" : `px-4 pb-8 sm:px-6 sm:pb-10 ${showAppearanceToggle ? "pt-14" : "pt-8 sm:pt-10"}`}`}
      style={{
        background:
          effective === "dark"
            ? "radial-gradient(120% 90% at 20% 0%, #2a3531 0%, #141a18 55%, #0b0f0e 100%)"
            : "radial-gradient(120% 90% at 20% 0%, #f3f6f1 0%, #dfe7e2 55%, #cdd8d2 100%)",
      }}
    >
      {showAppearanceToggle && !compact ? (
        <AppearanceToggle value={appearance} onChange={onAppearance} dark={effective === "dark"} />
      ) : null}
      <div ref={ref} className="flex min-w-0 flex-1 justify-center" dir="ltr">
        <div style={{ width: dims.w * scale, height: dims.h * scale, position: "relative" }}>
          <div style={{ position: "absolute", top: 0, left: 0, transform: `scale(${scale})`, transformOrigin: "top left" }}>
            {view && nowMs !== null ? (
              <WidgetPreview
                view={view}
                appearance={appearance}
                nowMs={nowMs}
                size={size}
                label={previewLabel(view, t(`size_${size}` as MessageKey), t("preview"))}
              />
            ) : (
              <div
                aria-hidden
                className="animate-pulse bg-white/60 dark:bg-white/10"
                style={{ width: dims.w, height: dims.h, borderRadius: 22 }}
              />
            )}
          </div>
        </div>
      </div>
      {showAppearanceToggle && compact ? (
        <AppearanceToggle value={appearance} onChange={onAppearance} dark={effective === "dark"} vertical />
      ) : null}
    </div>
  );
}

function AppearanceToggle({
  value,
  onChange,
  dark,
  vertical,
}: {
  value: Appearance;
  onChange: (a: Appearance) => void;
  dark: boolean;
  vertical?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div
      role="radiogroup"
      aria-label={t("previewToggle")}
      className={`z-10 flex shrink-0 gap-0.5 rounded-full p-0.5 ${vertical ? "flex-col" : "absolute top-2 ltr:right-2 rtl:left-2"} ${
        dark ? "bg-white/10" : "bg-black/5"
      }`}
    >
      {(["light", "dark"] as const).map((a) => {
        const Icon = a === "light" ? Sun : Moon;
        const on = value === a;
        return (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={t(a === "light" ? "theme_light" : "theme_dark")}
            title={t(a === "light" ? "theme_light" : "theme_dark")}
            onClick={() => onChange(a)}
            className={`grid size-8 place-items-center rounded-full transition-colors ${
              on
                ? dark
                  ? "bg-white/90 text-black"
                  : "bg-white text-black shadow-sm"
                : dark
                  ? "text-white/70 hover:text-white"
                  : "text-black/55 hover:text-black"
            }`}
          >
            <Icon aria-hidden className="size-4" />
          </button>
        );
      })}
    </div>
  );
}

/** A plain-text summary of the preview for screen readers. */
function previewLabel(view: View, sizeLabel: string, previewWord: string): string {
  const parts = [`${previewWord} · ${sizeLabel}`];
  if (view.heading) parts.push(view.heading);
  if (view.empty) parts.push(`${view.empty.title}. ${view.empty.subtitle}`);
  const f = view.finals;
  if (f) {
    if (f.header) parts.push(f.header);
    if (f.next) {
      const big = f.big && f.big.kind === "text" ? `${f.big.value} ${f.big.unit}` : "";
      parts.push([f.label, f.next.code, f.next.dateLabel, f.next.timeLabel, big, f.next.location].filter(Boolean).join(", "));
    }
    if (f.allDone) parts.push(`${f.allDone.title} ${f.allDone.subtitle}`);
    if (f.lastOne) parts.push(f.lastOne.title);
    for (const r of f.rows) {
      if (r.next) continue;
      parts.push([r.code, r.dateLabel, r.timeLabel, r.location].filter(Boolean).join(", "));
    }
    if (f.moreCount > 0) parts.push(`+${f.moreCount}`);
    if (!view.empty) parts.push(f.warning || f.progressLabel);
    return parts.join(". ");
  }
  const rows = [...(view.hero ? [view.hero] : []), ...view.rows, ...view.groups.flatMap((g) => g.rows)];
  for (const r of rows) {
    const bits = [r.code, r.dateLabel, r.timeLabel];
    if (r.countdown && r.countdown.kind === "text") bits.push(r.countdown.text);
    if (r.location) bits.push(r.location);
    parts.push(bits.filter(Boolean).join(", "));
  }
  if (view.moreCount > 0 && view.moreVisible) parts.push(`+${view.moreCount}`);
  return parts.join(". ");
}
