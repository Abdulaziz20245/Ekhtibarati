"use client";

import { Copy, Check, ExternalLink } from "lucide-react";
import { Suspense, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { buildIcs } from "@/lib/exams/ics";
import { coursesCount, MESSAGES } from "@/lib/i18n/messages";
import { MAX_COURSES, type Prefs, type PreviewSize, type SiteTheme } from "@/lib/prefs/storage";
import { usePrefs } from "@/lib/prefs/use-prefs";
import { useNow } from "@/lib/use-now";
import {
  buildView,
  DEFAULT_SETTINGS,
  formatDate,
  RIYADH_OFFSET_MS,
  sortByStart,
  toExam,
  type Appearance,
  type Dataset,
  type Exam,
  type Lang,
  type WidgetSettings,
} from "@/lib/widget/core";
import { Segmented, StepHeading } from "./controls";
import { CoursePicker } from "./course-picker";
import { Customizer } from "./customizer";
import { I18nProvider, useI18n } from "./i18n";
import { downloadText, InstallPanel, useCopy } from "./install-panel";
import { PreviewPanel } from "./preview-panel";
import { SiteFooter, SiteHeader, StorageNotice } from "./site-chrome";

interface Props {
  dataset: Dataset;
  /** NEXT_PUBLIC_SITE_URL when configured; otherwise the page's own origin is used. */
  configuredSiteUrl: string;
  githubUrl: string;
  termLabelAr: string;
}

function subscribeDarkScheme(cb: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

type ScriptModule = typeof import("@/lib/widget/script");

/**
 * The script generator carries the widget's full source, so it is loaded in
 * the background after the page becomes interactive instead of up front.
 */
function useScriptModule(enabled: boolean): ScriptModule | null {
  const [mod, setMod] = useState<ScriptModule | null>(null);
  useEffect(() => {
    if (!enabled || mod) return;
    let alive = true;
    import("@/lib/widget/script").then((m) => {
      if (alive) setMod(m);
    });
    return () => {
      alive = false;
    };
  }, [enabled, mod]);
  return mod;
}

function subscribeWide(cb: () => void) {
  const mq = window.matchMedia("(min-width: 1024px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** Matches Tailwind's lg breakpoint, where the preview moves into the sidebar. */
function useWide(): boolean | null {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia("(min-width: 1024px)").matches, () => null);
}

function useSystemDark(): boolean {
  return useSyncExternalStore(
    subscribeDarkScheme,
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
    () => false,
  );
}

export function fullDate(ms: number, lang: Lang): string {
  const year = new Date(ms + RIYADH_OFFSET_MS).getUTCFullYear();
  return lang === "ar" ? `${formatDate(ms, "date", "ar")} ${year}` : `${formatDate(ms, "date", "en")}, ${year}`;
}

export function ExamApp({ dataset, configuredSiteUrl, githubUrl, termLabelAr }: Props) {
  const exams = useMemo(() => sortByStart(dataset.exams.map(toExam)), [dataset]);
  const byId = useMemo(() => new Map(exams.map((e) => [e.id, e])), [exams]);
  const validIds = useMemo(() => new Set(byId.keys()), [byId]);
  const { prefs, update, reset, hydrated, storageAvailable } = usePrefs(dataset.term, validIds);
  const lang = prefs.siteLang;
  const systemDark = useSystemDark();
  const nowMinute = useNow(60_000);
  const wide = useWide();
  const siteDark = prefs.siteTheme === "dark" || (prefs.siteTheme === "system" && systemDark);
  const [previewAppearance, setPreviewAppearance] = useState<Appearance | null>(null);
  const appearance: Appearance = previewAppearance ?? (siteDark ? "dark" : "light");

  // Apply language and theme to <html> once the saved preferences are known.
  useEffect(() => {
    if (!hydrated) return;
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === "ar" ? "rtl" : "ltr";
    html.classList.toggle("dark", siteDark);
    html.removeAttribute("data-lang-pending");
  }, [hydrated, lang, siteDark]);

  // A shared link's courses were imported on load; drop the hash so removing one later sticks.
  useEffect(() => {
    if (hydrated && window.location.hash.length > 1) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, [hydrated]);

  const selected = useMemo(
    () => sortByStart(prefs.courses.map((id) => byId.get(id)).filter((e): e is Exam => Boolean(e))),
    [prefs.courses, byId],
  );
  const ids = useMemo(() => selected.map((e) => e.id), [selected]);

  const siteUrl = configuredSiteUrl || (hydrated ? window.location.origin : "");
  const scriptModule = useScriptModule(hydrated);
  const generated = useMemo(() => {
    if (!hydrated || ids.length === 0 || !scriptModule) return { script: null, error: false };
    try {
      const script = scriptModule.generateScript({
        settings: prefs.widget,
        dataset,
        ids,
        rooms: prefs.rooms,
        siteUrl,
        previewFamily: prefs.previewSize,
      });
      return { script, error: false };
    } catch {
      return { script: null, error: true };
    }
  }, [hydrated, ids, prefs.widget, prefs.rooms, prefs.previewSize, dataset, siteUrl, scriptModule]);

  const { state: copyState, copy } = useCopy(() => generated.script);

  const set = useCallback((patch: Partial<Prefs>) => update((p) => ({ ...p, ...patch })), [update]);
  const setWidget = useCallback((widget: WidgetSettings) => set({ widget }), [set]);
  const setSize = useCallback((previewSize: PreviewSize) => set({ previewSize }), [set]);

  const termShort = dataset.termLabel.replace(/^Term\s+/, "");
  const onDownload = () => {
    if (generated.script) downloadText(generated.script, "MyExams.js", "text/javascript;charset=utf-8");
  };
  const onCalendar = () => {
    const ics = buildIcs(selected, { term: dataset.term, nowMs: Date.now(), siteUrl: siteUrl || dataset.sourceUrl });
    downloadText(ics, `myexams-${termShort}.ics`, "text/calendar;charset=utf-8");
  };

  const updatedMs = Date.parse(dataset.fetchedAt);
  const termLabel = lang === "ar" ? termLabelAr : dataset.termLabel;

  return (
    <I18nProvider lang={lang}>
      <SkipLink />
      <SiteHeader
        theme={prefs.siteTheme}
        onTheme={(siteTheme: SiteTheme) => {
          set({ siteTheme });
          setPreviewAppearance(null);
        }}
        // The widget follows the site language when it is switched; it can still be set separately.
        onLang={(siteLang) => update((p) => ({ ...p, siteLang, widget: { ...p.widget, lang: siteLang } }))}
        githubUrl={githubUrl}
      />
      <main id="main" tabIndex={-1} className={`outline-none ${selected.length ? "pb-24 lg:pb-0" : ""}`}>
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Hero
            termLabel={termLabel}
            live={dataset.source === "live"}
            updated={fullDate(updatedMs, lang)}
            count={exams.length}
            sourceUrl={dataset.sourceUrl}
          />
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_372px] lg:gap-8 xl:gap-10">
            <div className="min-w-0 space-y-6">
              <Card labelledBy="step1">
                <StepHeading n={1} id="step1" title={MESSAGES[lang].step1} />
                {hydrated && !storageAvailable ? <StorageNotice /> : null}
                <CoursePicker
                  exams={exams}
                  selected={selected}
                  rooms={prefs.rooms}
                  maxCourses={MAX_COURSES}
                  clock={prefs.widget.clock}
                  nowMs={nowMinute}
                  onAdd={(id) =>
                    update((p) =>
                      p.courses.includes(id) || p.courses.length >= MAX_COURSES ? p : { ...p, courses: [...p.courses, id] },
                    )
                  }
                  onRemove={(id) =>
                    update((p) => {
                      const rooms = { ...p.rooms };
                      delete rooms[id];
                      return { ...p, courses: p.courses.filter((c) => c !== id), rooms };
                    })
                  }
                  onClear={() => set({ courses: [], rooms: {} })}
                  onRoom={(id, choice) =>
                    update((p) => {
                      const rooms = { ...p.rooms };
                      if (choice < 0) delete rooms[id];
                      else rooms[id] = choice;
                      return { ...p, rooms };
                    })
                  }
                  onCalendar={onCalendar}
                />
              </Card>

              <Card labelledBy="step2">
                <StepHeading n={2} id="step2" title={MESSAGES[lang].step2} />
                {/* On phones the preview stays pinned while the options scroll underneath. */}
                <div className="sticky top-14 z-20 -mx-4 mb-5 border-b border-line bg-surface px-4 pt-2 pb-3 sm:-mx-6 sm:px-6 lg:hidden">
                  <LivePreview
                    active={wide !== true}
                    selected={selected}
                    settings={prefs.widget}
                    rooms={prefs.rooms}
                    size={prefs.previewSize}
                    dataset={dataset}
                    appearance={appearance}
                    onAppearance={setPreviewAppearance}
                    compact
                  />
                </div>
                <Customizer
                  settings={prefs.widget}
                  size={prefs.previewSize}
                  onChange={setWidget}
                  onSize={setSize}
                  onReset={() => setWidget({ ...DEFAULT_SETTINGS, lang: prefs.widget.lang })}
                />
              </Card>

              <Card labelledBy="step3" id="install">
                <StepHeading n={3} id="step3" title={MESSAGES[lang].step3} />
                <InstallPanel
                  pending={ids.length > 0 && !scriptModule}
                  script={generated.script}
                  error={generated.error}
                  copyState={copyState}
                  onCopy={copy}
                  onDownload={onDownload}
                />
              </Card>
            </div>

            <aside className="sticky top-20 hidden lg:block" aria-labelledby="preview-heading">
              <div className="rounded-2xl border border-line bg-surface p-5 shadow-[0_1px_0_rgba(0,0,0,0.02)]">
                <PreviewAside
                  active={wide === true}
                  selected={selected}
                  prefs={prefs}
                  dataset={dataset}
                  appearance={appearance}
                  onAppearance={setPreviewAppearance}
                  onSize={setSize}
                  copyState={copyState}
                  onCopy={copy}
                  canCopy={generated.script !== null}
                />
              </div>
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter
        sourceUrl={dataset.sourceUrl}
        updatedLabel={fullDate(updatedMs, lang)}
        githubUrl={githubUrl}
        onResetAll={() => {
          reset();
          setPreviewAppearance(null);
        }}
      />
      {hydrated && selected.length > 0 ? (
        <PhoneBar count={selected.length} copyState={copyState} onCopy={copy} canCopy={generated.script !== null} />
      ) : null}
    </I18nProvider>
  );
}

function SkipLink() {
  const { t } = useI18n();
  return (
    <a
      href="#main"
      className="sr-only z-50 rounded-lg bg-brand px-4 py-2 font-medium text-on-brand focus:not-sr-only focus:fixed focus:top-2 focus:start-2"
    >
      {t("skipToContent")}
    </a>
  );
}

function Card({ children, labelledBy, id }: { children: React.ReactNode; labelledBy: string; id?: string }) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className="scroll-mt-20 rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_0_rgba(0,0,0,0.02)] sm:p-6"
    >
      {/* Each step hydrates as its own task, keeping the main thread responsive on slow phones. */}
      <Suspense fallback={null}>{children}</Suspense>
    </section>
  );
}

function Hero({
  termLabel,
  live,
  updated,
  count,
  sourceUrl,
}: {
  termLabel: string;
  live: boolean;
  updated: string;
  count: number;
  sourceUrl: string;
}) {
  const { t, lang } = useI18n();
  return (
    <section id="top" className="pt-8 pb-7 sm:pt-12 sm:pb-10">
      <p className="mb-3 text-sm font-semibold text-brand">{t("heroEyebrow", { term: termLabel })}</p>
      <h1 className="text-[2rem] leading-tight font-bold tracking-tight text-ink sm:text-5xl sm:leading-[1.1]">
        {t("tagline")}
      </h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-2 sm:text-lg">{t("intro")}</p>
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-ink-2 ring-1 ring-line">
          <span aria-hidden className={`size-2 rounded-full ${live ? "bg-brand" : "bg-warn"}`} />
          {live ? t("statusLive") : t("statusSnapshot")}
          <span className="whitespace-nowrap text-muted">· {updated}</span>
        </span>
        <span className="text-muted">{t("coursesInSchedule", { n: coursesCount(count, lang) })}</span>
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-brand underline-offset-2 hover:underline"
        >
          {t("officialSchedule")}
          <ExternalLink aria-hidden className="size-3.5" />
        </a>
      </div>
      {!live ? <p className="mt-3 max-w-2xl text-sm text-muted">{t("snapshotNote")}</p> : null}
    </section>
  );
}

interface LivePreviewProps {
  /** Only one preview (phone or sidebar) runs its clock at a time. */
  active: boolean;
  selected: Exam[];
  settings: WidgetSettings;
  rooms: Record<string, number>;
  size: PreviewSize;
  dataset: Dataset;
  appearance: Appearance;
  onAppearance: (a: Appearance) => void;
  compact?: boolean;
}

function LivePreview(props: LivePreviewProps) {
  return props.active ? <TickingPreview {...props} /> : <PreviewPanel view={null} nowMs={null} size={props.size} appearance={props.appearance} onAppearance={props.onAppearance} maxHeight={props.compact ? 168 : undefined} compact={props.compact} />;
}

function TickingPreview({ selected, settings, rooms, size, dataset, appearance, onAppearance, compact }: LivePreviewProps) {
  const nowMs = useNow(1000);
  const view = useMemo(
    () =>
      nowMs === null
        ? null
        : buildView({
            exams: selected,
            settings,
            family: size,
            nowMs,
            termLabel: dataset.termLabel,
            updatedAt: dataset.fetchedAt,
            rooms,
          }),
    [nowMs, selected, settings, size, dataset, rooms],
  );
  return (
    <PreviewPanel
      view={view}
      nowMs={nowMs}
      size={size}
      appearance={appearance}
      onAppearance={onAppearance}
      maxHeight={compact ? 168 : undefined}
      compact={compact}
    />
  );
}

function PreviewAside({
  active,
  selected,
  prefs,
  dataset,
  appearance,
  onAppearance,
  onSize,
  copyState,
  onCopy,
  canCopy,
}: {
  active: boolean;
  selected: Exam[];
  prefs: Prefs;
  dataset: Dataset;
  appearance: Appearance;
  onAppearance: (a: Appearance) => void;
  onSize: (s: PreviewSize) => void;
  copyState: "idle" | "copied" | "failed";
  onCopy: () => void;
  canCopy: boolean;
}) {
  const { t } = useI18n();
  return (
    <div>
      <h2 id="preview-heading" className="mb-4 text-base font-semibold text-ink">
        {t("preview")}
      </h2>
      <LivePreview
        active={active}
        selected={selected}
        settings={prefs.widget}
        rooms={prefs.rooms}
        size={prefs.previewSize}
        dataset={dataset}
        appearance={appearance}
        onAppearance={onAppearance}
      />
      <div className="mt-4">
        <Segmented<PreviewSize>
          label={t("previewSize")}
          hideLabel
          value={prefs.previewSize}
          onChange={onSize}
          size="sm"
          options={(["small", "medium", "large"] as const).map((v) => ({ value: v, label: t(`size_${v}`) }))}
        />
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        {t("previewTime")} {t("previewNote")}
      </p>
      <button
        type="button"
        onClick={onCopy}
        disabled={!canCopy}
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50"
      >
        {copyState === "copied" ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
        {copyState === "copied" ? t("copied") : t("copy")}
      </button>
      {!canCopy ? <p className="mt-2 text-center text-xs text-muted">{t("needCourses")}</p> : null}
    </div>
  );
}

function PhoneBar({
  count,
  copyState,
  onCopy,
  canCopy,
}: {
  count: number;
  copyState: "idle" | "copied" | "failed";
  onCopy: () => void;
  canCopy: boolean;
}) {
  const { t, lang } = useI18n();
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-ink">{coursesCount(count, lang)}</div>
          <a href="#install" className="text-xs font-medium text-brand underline-offset-2 hover:underline">
            {t("jumpToInstall")}
          </a>
        </div>
        <button
          type="button"
          onClick={onCopy}
          disabled={!canCopy}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-on-brand shadow-sm disabled:opacity-50"
        >
          {copyState === "copied" ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
          {copyState === "copied" ? t("copied") : t("copy")}
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {copyState === "copied" ? t("copied") : copyState === "failed" ? t("copyFailed") : ""}
      </p>
    </div>
  );
}
