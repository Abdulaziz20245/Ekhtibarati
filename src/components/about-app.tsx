"use client";

import { ArrowLeft, ArrowRight, Code, Database, ExternalLink, Lightbulb, RefreshCw, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { CURRENT_TERM } from "@/lib/exams/terms";
import { MAKER, type Maker } from "@/lib/maker";
import { usePrefs } from "@/lib/prefs/use-prefs";
import { I18nProvider, useI18n } from "./i18n";
import { SiteFooter, SiteHeader, useSiteChrome } from "./site-chrome";

// The about page selects no courses, so no course ids are accepted from the link.
const NO_IDS = new Set<string>();

export function AboutApp({ githubUrl, officialUrl }: { githubUrl: string; officialUrl: string }) {
  const { prefs, update, reset, hydrated } = usePrefs(CURRENT_TERM, NO_IDS);
  useSiteChrome(prefs.siteLang, prefs.siteTheme, hydrated);
  return (
    <I18nProvider lang={prefs.siteLang}>
      <SiteHeader
        page="about"
        theme={prefs.siteTheme}
        onTheme={(siteTheme) => update((p) => ({ ...p, siteTheme }))}
        onLang={(siteLang) => update((p) => ({ ...p, siteLang, widget: { ...p.widget, lang: siteLang } }))}
        githubUrl={githubUrl}
      />
      <main id="main" className="mx-auto max-w-3xl px-4 pt-10 pb-6 sm:px-6 sm:pt-16">
        <AboutContent githubUrl={githubUrl} officialUrl={officialUrl} />
      </main>
      <SiteFooter sourceUrl={officialUrl} githubUrl={githubUrl} onResetAll={reset} />
    </I18nProvider>
  );
}

function AboutContent({ githubUrl, officialUrl }: { githubUrl: string; officialUrl: string }) {
  const { t, lang } = useI18n();
  const Arrow = lang === "ar" ? ArrowLeft : ArrowRight;
  const how = [
    { icon: Database, title: t("aboutHow1Title"), body: t("aboutHow1") },
    { icon: RefreshCw, title: t("aboutHow2Title"), body: t("aboutHow2") },
    { icon: ShieldCheck, title: t("aboutHow3Title"), body: t("aboutHow3") },
  ];
  return (
    <>
      <p className="mb-3 text-sm font-semibold text-brand">{t("navAbout")}</p>
      <h1 className="text-[2rem] leading-tight font-bold tracking-tight text-ink sm:text-5xl sm:leading-[1.1]">
        {t("aboutTitle")}
      </h1>
      <p className="mt-4 text-base leading-relaxed text-ink-2 sm:text-lg">{t("aboutLead")}</p>

      {MAKER ? <MakerCard maker={MAKER} /> : null}

      <section aria-labelledby="how" className="mt-12">
        <h2 id="how" className="mb-4 text-lg font-semibold text-ink sm:text-xl">
          {t("aboutHowTitle")}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {how.map(({ icon: Icon, title, body }) => (
            <li key={title} className="rounded-2xl border border-line bg-surface p-5">
              <span aria-hidden className="mb-3 grid size-9 place-items-center rounded-xl bg-brand-soft text-brand">
                <Icon className="size-[18px]" />
              </span>
              <h3 className="font-semibold text-ink">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="note" className="mt-8 rounded-2xl bg-surface-2 p-5 sm:p-6">
        <h2 id="note" className="font-semibold text-ink">
          {t("aboutOfficialTitle")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">{t("disclaimer")}</p>
        <a
          href={officialUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand underline-offset-2 hover:underline"
        >
          {t("officialSchedule")}
          <ExternalLink aria-hidden className="size-3.5" />
        </a>
      </section>

      <div className="mt-10 flex flex-wrap items-center gap-3">
        <Link
          href="/"
          className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand px-5 text-base font-semibold text-on-brand shadow-sm hover:bg-brand-strong"
        >
          {t("aboutCta")}
          <Arrow aria-hidden className="size-5" />
        </Link>
        <Link
          href="/feedback"
          className="inline-flex min-h-12 items-center gap-2 rounded-xl px-4 text-sm font-medium text-ink-2 ring-1 ring-line ring-inset hover:bg-surface-2"
        >
          <Lightbulb aria-hidden className="size-4" />
          {t("aboutFeedback")}
        </Link>
        {githubUrl ? (
          <a
            href={githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center gap-2 rounded-xl px-4 text-sm font-medium text-ink-2 ring-1 ring-line ring-inset hover:bg-surface-2"
          >
            <Code aria-hidden className="size-4" />
            {t("sourceCode")}
          </a>
        ) : null}
      </div>
    </>
  );
}

function MakerCard({ maker }: { maker: Maker }) {
  const { t, lang } = useI18n();
  const name = maker.name[lang];
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
  return (
    <section aria-labelledby="maker" className="mt-10 rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h2 id="maker" className="mb-4 text-xs font-semibold tracking-wide text-muted uppercase">
        {t("aboutMaker")}
      </h2>
      <div className="flex items-start gap-4">
        {maker.photo ? (
          <Image
            src={maker.photo}
            alt=""
            width={72}
            height={72}
            unoptimized
            className="size-16 shrink-0 rounded-full object-cover ring-1 ring-line sm:size-[72px]"
          />
        ) : (
          <span
            aria-hidden
            className="grid size-16 shrink-0 place-items-center rounded-full bg-brand-soft text-xl font-bold text-brand sm:size-[72px]"
          >
            {initials}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-lg font-semibold text-ink">{name}</p>
          <p className="mt-1 leading-relaxed whitespace-pre-line text-ink-2">{maker.bio[lang]}</p>
          {maker.links.length ? (
            <ul className="mt-3 flex flex-wrap gap-2">
              {maker.links.map((l) => (
                <li key={l.url}>
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer me"
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-ink-2 ring-1 ring-line ring-inset hover:bg-surface-2"
                  >
                    {l.label}
                    {l.handle ? (
                      <span dir="ltr" className="font-normal text-muted">
                        {l.handle}
                      </span>
                    ) : null}
                    <ExternalLink aria-hidden className="size-3.5" />
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </section>
  );
}
