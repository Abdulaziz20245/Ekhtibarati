"use client";

import { Code, ExternalLink, House, Info, Languages, Monitor, Moon, ShieldCheck, Sun } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MAKER } from "@/lib/maker";
import type { SiteTheme } from "@/lib/prefs/storage";
import type { Lang } from "@/lib/widget/core";
import { useI18n } from "./i18n";

function subscribeDarkScheme(cb: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function useSystemDark(): boolean {
  return useSyncExternalStore(
    subscribeDarkScheme,
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
    () => false,
  );
}

/** Applies the saved language and theme to <html> once preferences are known. Returns whether the site is dark. */
export function useSiteChrome(lang: Lang, theme: SiteTheme, hydrated: boolean): boolean {
  const systemDark = useSystemDark();
  const dark = theme === "dark" || (theme === "system" && systemDark);
  useEffect(() => {
    if (!hydrated) return;
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === "ar" ? "rtl" : "ltr";
    html.classList.toggle("dark", dark);
    html.removeAttribute("data-lang-pending");
  }, [hydrated, lang, dark]);
  return dark;
}

export function Logo({ className = "" }: { className?: string }) {
  return <Image src="/brand/mark-128.png" alt="" width={64} height={64} unoptimized className={`rounded-[22%] ${className}`} />;
}

export function SiteHeader({
  theme,
  onTheme,
  onLang,
  githubUrl,
  page = "home",
}: {
  theme: SiteTheme;
  onTheme: (t: SiteTheme) => void;
  onLang: (l: Lang) => void;
  githubUrl: string;
  page?: "home" | "about" | "feedback";
}) {
  const { t, lang } = useI18n();
  const other: Lang = lang === "ar" ? "en" : "ar";
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/85 backdrop-blur-md supports-[backdrop-filter]:bg-paper/70">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Link href="/" className="-ms-1 flex items-center gap-2.5 rounded-lg px-1 py-1">
          <Logo className="size-8" />
          <span className="flex items-baseline gap-2">
            <span className="text-[17px] font-bold tracking-tight text-ink">{t("brand")}</span>
            <span className="hidden text-xs font-medium text-muted sm:inline" lang={other}>
              {t("brandAlt")}
            </span>
          </span>
        </Link>
        <div className="ms-auto flex items-center gap-1">
          <Link
            href={page === "home" ? "/about" : "/"}
            aria-label={page === "home" ? t("navAbout") : t("navHome")}
            className="inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-ink-2 hover:bg-surface-2 hover:text-ink sm:px-2.5"
          >
            {page === "home" ? <Info aria-hidden className="size-4" /> : <House aria-hidden className="size-4" />}
            <span className="hidden sm:inline">{page === "home" ? t("navAbout") : t("navHome")}</span>
          </Link>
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
  const current = items.find((i) => i.v === value) ?? items[0];
  const next = items[(items.indexOf(current) + 1) % items.length];
  const CurrentIcon = current.icon;
  return (
    <>
      {/* Phones: one button that cycles Auto, Light, Dark. */}
      <button
        type="button"
        onClick={() => onChange(next.v)}
        aria-label={`${t("themeLabel")}: ${current.label}`}
        title={`${t("themeLabel")}: ${current.label}`}
        className="grid size-10 place-items-center rounded-lg text-ink-2 hover:bg-surface-2 hover:text-ink sm:hidden"
      >
        <CurrentIcon aria-hidden className="size-[18px]" />
      </button>
      <div role="radiogroup" aria-label={t("themeLabel")} className="hidden rounded-lg bg-surface-2 p-0.5 ring-1 ring-line ring-inset sm:flex">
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
    </>
  );
}

export function SiteFooter({
  sourceUrl,
  updatedLabel,
  onResetAll,
  githubUrl,
}: {
  sourceUrl: string;
  updatedLabel?: string;
  onResetAll: () => void;
  githubUrl: string;
}) {
  const { t, lang } = useI18n();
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
          {MAKER ? (
            <p className="text-ink-2">
              {t("madeBy")}{" "}
              <Link href="/about" className="font-medium text-brand underline-offset-2 hover:underline">
                {MAKER.name[lang]}
              </Link>
            </p>
          ) : null}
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
          {updatedLabel ? (
            <p className="text-muted">
              {t("dataUpdated")}: <span className="text-ink-2">{updatedLabel}</span>
            </p>
          ) : null}
          <p>
            <Link href="/about" className="text-ink-2 underline-offset-2 hover:underline">
              {t("navAbout")}
            </Link>
          </p>
          <p>
            <Link href="/feedback" className="text-ink-2 underline-offset-2 hover:underline">
              {t("navFeedback")}
            </Link>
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
