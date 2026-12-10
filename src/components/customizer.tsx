"use client";

import { CalendarRange, Check, GraduationCap, ListOrdered, Pipette, RotateCcw, Timer } from "lucide-react";
import { useId } from "react";
import type { MessageKey } from "@/lib/i18n/messages";
import type { PreviewSize } from "@/lib/prefs/storage";
import {
  ACCENT_PRESETS,
  HEADING_MAX,
  isHexColor,
  resolvePalette,
  sanitizeSettings,
  type BackgroundStyle,
  type Clock,
  type DateStyle,
  type Density,
  type FontStyle,
  type Lang,
  type Layout,
  type ThemeMode,
  type WidgetSettings,
} from "@/lib/widget/core";
import { Group, Segmented, Switch } from "./controls";
import { useI18n } from "./i18n";

interface Props {
  settings: WidgetSettings;
  size: PreviewSize;
  onChange: (next: WidgetSettings) => void;
  onSize: (size: PreviewSize) => void;
  onReset: () => void;
}

const LAYOUTS: { id: Layout; icon: typeof Timer }[] = [
  { id: "finals", icon: GraduationCap },
  { id: "countdown", icon: Timer },
  { id: "list", icon: ListOrdered },
  { id: "timeline", icon: CalendarRange },
];

export function Customizer({ settings: s, size, onChange, onSize, onReset }: Props) {
  const { t } = useI18n();
  // Every change goes through the same sanitizer the script uses.
  const set = <K extends keyof WidgetSettings>(key: K, value: WidgetSettings[K]) =>
    onChange(sanitizeSettings({ ...s, [key]: value }));

  const adjusted = accentWasAdjusted(s);
  // The finals design has its own fixed look, so the appearance controls don't apply to it.
  const finals = s.layout === "finals";

  return (
    <div className="space-y-6">
      <Group title={t("groupLayout")}>
        <LayoutTiles value={s.layout} onChange={(v) => set("layout", v)} />
        {finals ? <p className="mt-3 text-xs text-muted">{t("finalsNote")}</p> : null}
        <div className="mt-4">
          <Segmented<PreviewSize>
            label={t("previewSize")}
            value={size}
            onChange={onSize}
            options={(["small", "medium", "large"] as const).map((v) => ({
              value: v,
              label: t(`size_${v}`),
            }))}
          />
        </div>
      </Group>

      {finals ? null : (
        <Group title={t("groupAppearance")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Segmented<ThemeMode>
              label={t("theme")}
              value={s.theme}
              onChange={(v) => set("theme", v)}
              options={(["system", "light", "dark"] as const).map((v) => ({
                value: v,
                label: t(`theme_${v}`),
              }))}
            />
            <Segmented<FontStyle>
              label={t("font")}
              value={s.font}
              onChange={(v) => set("font", v)}
              options={(["system", "rounded"] as const).map((v) => ({
                value: v,
                label: <span className={v === "rounded" ? "widget-font-rounded" : ""}>{t(`font_${v}`)}</span>,
              }))}
            />
          </div>
          <div className="mt-4">
            <Segmented<BackgroundStyle>
              label={t("background")}
              value={s.background}
              onChange={(v) => set("background", v)}
              size="sm"
              options={(["plain", "tint", "gradient", "accent"] as const).map((v) => ({
                value: v,
                label: t(`background_${v}`),
                disabled: v === "gradient" && s.theme === "system",
                title: v === "gradient" && s.theme === "system" ? t("gradientNeedsTheme") : undefined,
              }))}
            />
            {s.theme === "system" ? <p className="mt-2 text-xs text-muted">{t("gradientNeedsTheme")}</p> : null}
          </div>
          <div className="mt-4">
            <AccentPicker value={s.accent} onChange={(v) => set("accent", v)} />
            {adjusted ? (
              <p className="mt-2 text-xs text-muted" aria-live="polite">
                {t("contrastAdjusted")}
              </p>
            ) : null}
          </div>
          <div className="mt-4">
            <Segmented<Density>
              label={t("density")}
              value={s.density}
              onChange={(v) => set("density", v)}
              options={(["comfortable", "compact"] as const).map((v) => ({
                value: v,
                label: t(`density_${v}`),
              }))}
            />
          </div>
        </Group>
      )}

      <Group title={t("groupContent")}>
        <div className="divide-y divide-line">
          {finals ? null : (
            <Switch label={t("showCountdown")} checked={s.showCountdown} onChange={(v) => set("showCountdown", v)} />
          )}
          <Switch label={t("showTitle")} checked={s.showTitle} onChange={(v) => set("showTitle", v)} />
          <Switch label={t("showLocation")} checked={s.showLocation} onChange={(v) => set("showLocation", v)} />
          <div>
            <Switch label={t("showHeading")} checked={s.showHeading} onChange={(v) => set("showHeading", v)} />
            {s.showHeading ? (
              <HeadingInput value={s.heading} onChange={(v) => set("heading", v)} lang={s.lang} />
            ) : null}
          </div>
          <Switch label={t("showTerm")} checked={s.showTerm} onChange={(v) => set("showTerm", v)} />
          {finals ? null : (
            <>
              <Switch label={t("showUpdated")} checked={s.showUpdated} onChange={(v) => set("showUpdated", v)} />
              <Switch label={t("highlightNext")} checked={s.highlightNext} onChange={(v) => set("highlightNext", v)} />
            </>
          )}
          <Switch label={t("showCompleted")} checked={s.showCompleted} onChange={(v) => set("showCompleted", v)} />
          <MaxItems value={s.maxItems} onChange={(v) => set("maxItems", v)} />
        </div>
      </Group>

      <Group title={t("groupFormat")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Segmented<Lang>
            label={t("widgetLang")}
            value={s.lang}
            onChange={(v) => set("lang", v)}
            options={[
              { value: "ar", label: <span lang="ar">{t("langAr")}</span> },
              { value: "en", label: <span lang="en">{t("langEn")}</span> },
            ]}
          />
          <Segmented<Clock>
            label={t("clock")}
            value={s.clock}
            onChange={(v) => set("clock", v)}
            options={(["12h", "24h"] as const).map((v) => ({
              value: v,
              label: t(`clock_${v}`),
            }))}
          />
        </div>
        {finals ? null : (
          <div className="mt-4">
            <Segmented<DateStyle>
              label={t("dateStyle")}
              value={s.dateStyle}
              onChange={(v) => set("dateStyle", v)}
              options={(["weekday", "date", "both"] as const).map((v) => ({
                value: v,
                label: t(`dateStyle_${v}`),
              }))}
            />
          </div>
        )}
      </Group>

      <div className="border-t border-line pt-4">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          <RotateCcw aria-hidden className="size-4" />
          {t("resetDesign")}
        </button>
      </div>
    </div>
  );
}

function LayoutTiles({ value, onChange }: { value: Layout; onChange: (v: Layout) => void }) {
  const { t } = useI18n();
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">{t("groupLayout")}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {LAYOUTS.map(({ id, icon: Icon }) => {
          const on = value === id;
          return (
            <label
              key={id}
              className={`relative flex min-h-24 cursor-pointer flex-col gap-2 rounded-xl p-3 ring-1 transition-colors ring-inset has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)] ${
                on ? "bg-brand-soft ring-2 ring-brand" : "bg-surface ring-line hover:ring-line-strong"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={id}
                checked={on}
                onChange={() => onChange(id)}
                className="sr-only"
              />
              <Icon aria-hidden className={`size-5 ${on ? "text-brand" : "text-muted"}`} />
              <span className="text-sm font-semibold text-ink">{t(`layout_${id}` as MessageKey)}</span>
              <span className="hidden text-xs leading-snug text-muted sm:block">
                {t(`layout_${id}_desc` as MessageKey)}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function AccentPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  const name = useId();
  const customId = useId();
  const isPreset = ACCENT_PRESETS.some((p) => p.hex.toUpperCase() === value.toUpperCase());
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-ink-2">{t("accent")}</legend>
      <div className="flex flex-wrap items-center gap-2">
        {ACCENT_PRESETS.map((p) => {
          const on = p.hex.toUpperCase() === value.toUpperCase();
          return (
            <label
              key={p.id}
              title={t(`accent_${p.id}` as MessageKey)}
              className="relative grid size-11 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)]"
            >
              <input
                type="radio"
                name={name}
                value={p.hex}
                checked={on}
                onChange={() => onChange(p.hex)}
                className="sr-only"
                aria-label={t(`accent_${p.id}` as MessageKey)}
              />
              <span
                aria-hidden
                className={`grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-surface ${
                  on ? "ring-2 ring-ink" : "ring-1 ring-black/10 dark:ring-white/15"
                }`}
                style={{ background: p.hex }}
              >
                {on ? <Check className="size-4 text-white drop-shadow" strokeWidth={3} /> : null}
              </span>
            </label>
          );
        })}
        <label
          htmlFor={customId}
          title={t("accentCustom")}
          className={`relative grid size-11 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)]`}
        >
          <span className="sr-only">{t("accentCustom")}</span>
          <span
            aria-hidden
            className={`grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-surface ${
              !isPreset ? "ring-2 ring-ink" : "ring-1 ring-line-strong"
            }`}
            style={{
              background: !isPreset
                ? value
                : "conic-gradient(from 90deg, #e11d48, #f59e0b, #16a34a, #0891b2, #4f46e5, #c026d3, #e11d48)",
            }}
          >
            <Pipette className="size-4 text-white drop-shadow" />
          </span>
          <input
            id={customId}
            type="color"
            value={isHexColor(value) ? value.toLowerCase() : "#0e7a5a"}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        {!isPreset ? (
          <span className="ltr-token ms-1 text-xs font-medium text-muted" dir="ltr">
            {value.toUpperCase()}
          </span>
        ) : null}
      </div>
    </fieldset>
  );
}

function HeadingInput({ value, onChange, lang }: { value: string; onChange: (v: string) => void; lang: Lang }) {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className="pb-3">
      <label htmlFor={id} className="sr-only">
        {t("headingLabel")}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={HEADING_MAX}
        // The widget's own language decides the placeholder text shown in the widget.
        placeholder={lang === "ar" ? "اختباراتي" : "My Exams"}
        dir="auto"
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-base text-ink placeholder:text-muted/80 focus:border-brand focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--focus)] sm:text-sm"
      />
    </div>
  );
}

function MaxItems({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 py-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {t("maxItems")}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="min-h-10 rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink"
      >
        <option value={0}>{t("maxItemsAuto")}</option>
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </div>
  );
}

/** True when the chosen accent had to be shifted to stay readable in the active theme(s). */
export function accentWasAdjusted(s: WidgetSettings): boolean {
  if (s.background === "accent") return false;
  const appearances = s.theme === "system" ? (["light", "dark"] as const) : [s.theme];
  return appearances.some((a) => resolvePalette(s, a).accent.toUpperCase() !== s.accent.toUpperCase());
}
