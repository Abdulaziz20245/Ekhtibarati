"use client";

import { Code, ExternalLink, Info, Languages, Monitor, Moon, ShieldCheck, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SiteTheme } from "@/lib/prefs/storage";
import type { Lang } from "@/lib/widget/core";
import { useI18n } from "./i18n";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      <rect width="64" height="64" rx="15" fill="#0B6B4F" />
      <path d="M32 14a18 18 0 1 1-18 18" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      <path d="M32 22v10l6.5 4" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="14" cy="32" r="3.2" fill="#9FE3C6" />
    </svg>
  );
}

export function SiteHeader({
  theme,
  onTheme,
  onLang,
  githubUrl,
}: {
  theme: SiteTheme;
  onTheme: (t: SiteTheme) => void;
  onLang: (l: Lang) => void;
  githubUrl: string;
}) {
  const { t, lang } = useI18n();
  const other: Lang = lang === "ar" ? "en" : "ar";
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/85 backdrop-blur-md supports-[backdrop-filter]:bg-paper/70">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <a href="#top" className="-ms-1 flex items-center gap-2.5 rounded-lg px-1 py-1">
          <Logo className="size-8" />
          <span className="flex items-baseline gap-2">
            <span className="text-[17px] font-bold tracking-tight text-ink">{t("brand")}</span>
            <span className="hidden text-xs font-medium text-muted sm:inline" lang={other}>
              {t("brandAlt")}
            </span>
          </span>
        </a>
        <div className="ms-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => onLang(other)}
            aria-label={t("switchLangLabel")}
            lang={other}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <Languages aria-hidden className="size-4" />
            {t("switchLang")}
          </button>
          <ThemeSwitch value={theme} onChange={onTheme} />
          {githubUrl ? (
            <a
              href={githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("sourceCode")}
              title={t("sourceCode")}
              className="hidden size-10 place-items-center rounded-lg text-ink-2 hover:bg-surface-2 hover:text-ink sm:grid"
            >
              <Code aria-hidden className="size-[18px]" />
            </a>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function ThemeSwitch({ value, onChange }: { value: SiteTheme; onChange: (t: SiteTheme) => void }) {
  const { t } = useI18n();
  const items: { v: SiteTheme; icon: typeof Sun; label: string }[] = [
    { v: "system", icon: Monitor, label: t("themeSystem") },
    { v: "light", icon: Sun, label: t("themeLight") },
    { v: "dark", icon: Moon, label: t("themeDark") },
  ];
  return (
    <div role="radiogroup" aria-label={t("themeLabel")} className="flex rounded-lg bg-surface-2 p-0.5 ring-1 ring-line ring-inset">
      {items.map(({ v, icon: Icon, label }) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          aria-label={label}
          title={label}
          onClick={() => onChange(v)}
          className={`grid size-9 place-items-center rounded-md transition-colors ${
            value === v ? "bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)] ring-1 ring-line" : "text-muted hover:text-ink"
          }`}
        >
          <Icon aria-hidden className="size-4" />
        </button>
      ))}
    </div>
  );
}

export function SiteFooter({
  sourceUrl,
  updatedLabel,
  onResetAll,
  githubUrl,
}: {
  sourceUrl: string;
  updatedLabel: string;
  onResetAll: () => void;
  githubUrl: string;
}) {
  const { t } = useI18n();
  const [armed, setArmed] = useState(false);
  const [done, setDone] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onReset = () => {
    window.clearTimeout(timer.current);
    if (!armed) {
      setArmed(true);
      setDone(false);
      timer.current = window.setTimeout(() => setArmed(false), 4000);
      return;
    }
    onResetAll();
    setArmed(false);
    setDone(true);
    timer.current = window.setTimeout(() => setDone(false), 4000);
  };

  return (
    <footer className="mt-16 border-t border-line bg-surface/60">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:px-6 md:grid-cols-[1.4fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Logo className="size-6" />
            <span className="font-semibold text-ink">{t("brand")}</span>
            <span className="rounded-full px-2 py-0.5 text-[11px] font-medium text-muted ring-1 ring-line">{t("unofficial")}</span>
          </div>
          <p className="max-w-prose leading-relaxed text-ink-2">{t("disclaimer")}</p>
          <p className="flex items-start gap-2 leading-relaxed text-muted">
            <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t("privacy")}
          </p>
        </div>
        <div className="space-y-3 md:justify-self-end">
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-brand underline-offset-2 hover:underline"
          >
            {t("officialSchedule")}
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
          <p className="text-muted">
            {t("dataUpdated")}: <span className="text-ink-2">{updatedLabel}</span>
          </p>
          {githubUrl ? (
            <a
              href={githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-ink-2 underline-offset-2 hover:underline"
            >
              <Code aria-hidden className="size-4" />
              {t("sourceCode")}
            </a>
          ) : null}
          <div>
            <button
              type="button"
              onClick={onReset}
              className={`min-h-10 rounded-lg px-3 text-sm font-medium transition-colors ${
                armed ? "bg-danger text-paper" : "text-danger ring-1 ring-line hover:bg-danger-soft"
              }`}
            >
              {armed ? t("resetConfirm") : t("resetAll")}
            </button>
            <p className="mt-2 min-h-5 text-xs text-muted" aria-live="polite">
              {done ? t("resetDone") : ""}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}

export function StorageNotice() {
  const { t } = useI18n();
  return (
    <p role="status" className="mb-4 flex items-start gap-2 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
      {t("storageUnavailable")}
    </p>
  );
}
