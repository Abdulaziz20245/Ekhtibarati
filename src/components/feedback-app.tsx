"use client";

import { Bug, CircleCheck, ExternalLink, Lightbulb, LoaderCircle, MessageCircle, Send, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { CURRENT_TERM } from "@/lib/exams/terms";
import { CONTACT_MAX, MESSAGE_MAX, MESSAGE_MIN, cleanText, type FeedbackKind } from "@/lib/feedback";
import type { MessageKey } from "@/lib/i18n/messages";
import { MAKER } from "@/lib/maker";
import { usePrefs } from "@/lib/prefs/use-prefs";
import { I18nProvider, useI18n } from "./i18n";
import { SiteFooter, SiteHeader, useSiteChrome } from "./site-chrome";

// The feedback page selects no courses, so no course ids are accepted from the link.
const NO_IDS = new Set<string>();

export function FeedbackApp({ githubUrl, officialUrl, enabled }: { githubUrl: string; officialUrl: string; enabled: boolean }) {
  const { prefs, update, reset, hydrated } = usePrefs(CURRENT_TERM, NO_IDS);
  useSiteChrome(prefs.siteLang, prefs.siteTheme, hydrated);
  return (
    <I18nProvider lang={prefs.siteLang}>
      <SiteHeader
        page="feedback"
        theme={prefs.siteTheme}
        onTheme={(siteTheme) => update((p) => ({ ...p, siteTheme }))}
        onLang={(siteLang) => update((p) => ({ ...p, siteLang, widget: { ...p.widget, lang: siteLang } }))}
        githubUrl={githubUrl}
      />
      <main id="main" className="mx-auto max-w-2xl px-4 pt-10 pb-6 sm:px-6 sm:pt-16">
        <FeedbackContent enabled={enabled} />
      </main>
      <SiteFooter sourceUrl={officialUrl} githubUrl={githubUrl} onResetAll={reset} />
    </I18nProvider>
  );
}

function FeedbackContent({ enabled }: { enabled: boolean }) {
  const { t } = useI18n();
  return (
    <>
      <p className="mb-3 text-sm font-semibold text-brand">{t("navFeedback")}</p>
      <h1 className="text-[2rem] leading-tight font-bold tracking-tight text-ink sm:text-5xl sm:leading-[1.1]">
        {t("feedbackTitle")}
      </h1>
      <p className="mt-4 text-base leading-relaxed text-ink-2 sm:text-lg">{t("feedbackLead")}</p>
      <div className="mt-8">{enabled ? <FeedbackForm /> : <FeedbackOff />}</div>
    </>
  );
}

type Status = "idle" | "sending" | "sent";

const KINDS: { value: FeedbackKind; icon: typeof Lightbulb; label: MessageKey; placeholder: MessageKey }[] = [
  { value: "idea", icon: Lightbulb, label: "feedbackIdea", placeholder: "feedbackPlaceholderIdea" },
  { value: "problem", icon: Bug, label: "feedbackProblem", placeholder: "feedbackPlaceholderProblem" },
  { value: "other", icon: MessageCircle, label: "feedbackOther", placeholder: "feedbackPlaceholderOther" },
];

const ERRORS: Record<string, MessageKey> = {
  too_short: "feedbackTooShort",
  too_long: "feedbackTooLong",
  rate_limited: "feedbackRateLimited",
  not_configured: "feedbackOff",
};

function FeedbackForm() {
  const { t, lang } = useI18n();
  const ids = useId();
  const [kind, setKind] = useState<FeedbackKind>("idea");
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [trap, setTrap] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<MessageKey | null>(null);
  const openedAt = useRef(0);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);
  useEffect(() => {
    if (status === "sent") doneRef.current?.focus();
  }, [status]);

  const length = message.trim().length;
  const placeholder = t(KINDS.find((k) => k.value === kind)!.placeholder);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status === "sending") return;
    if (cleanText(message).length < MESSAGE_MIN) {
      setError("feedbackTooShort");
      messageRef.current?.focus();
      return;
    }
    setError(null);
    setStatus("sending");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, message, contact, lang, website: trap, elapsed: Date.now() - openedAt.current }),
      });
      if (res.ok) {
        setStatus("sent");
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(ERRORS[body.error ?? ""] ?? "feedbackFailed");
    } catch {
      setError("feedbackFailed");
    }
    setStatus("idle");
  };

  if (status === "sent") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-center sm:p-8">
        <CircleCheck aria-hidden className="mx-auto size-10 text-brand" />
        <h2 ref={doneRef} tabIndex={-1} className="mt-3 text-xl font-semibold text-ink outline-none">
          {t("feedbackSent")}
        </h2>
        <p className="mt-2 text-ink-2">{t("feedbackSentBody")}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setMessage("");
              setContact("");
              setStatus("idle");
              openedAt.current = Date.now();
            }}
            className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-medium text-ink-2 ring-1 ring-line ring-inset hover:bg-surface-2"
          >
            {t("feedbackAnother")}
          </button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-on-brand hover:bg-brand-strong"
          >
            {t("navHome")}
          </Link>
        </div>
      </div>
    );
  }

  const messageId = `${ids}-message`;
  const contactId = `${ids}-contact`;
  const countId = `${ids}-count`;
  const errorId = `${ids}-error`;
  const sending = status === "sending";

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6 rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink-2">{t("feedbackKind")}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {KINDS.map(({ value, icon: Icon, label }) => (
            <label
              key={value}
              className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl px-3.5 text-sm font-medium ring-inset transition-colors select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--focus)] ${
                kind === value ? "bg-brand-soft text-ink ring-2 ring-brand" : "text-ink-2 ring-1 ring-line hover:bg-surface-2"
              }`}
            >
              <input
                type="radio"
                name={`${ids}-kind`}
                value={value}
                checked={kind === value}
                onChange={() => setKind(value)}
                className="sr-only"
              />
              <Icon aria-hidden className={`size-[18px] shrink-0 ${kind === value ? "text-brand" : "text-muted"}`} />
              {t(label)}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <label htmlFor={messageId} className="text-sm font-medium text-ink-2">
            {t("feedbackMessage")}
          </label>
          <span id={countId} className={`text-xs tabular-nums ${length > MESSAGE_MAX ? "text-danger" : "text-muted"}`}>
            {t("feedbackChars", { n: length, max: MESSAGE_MAX })}
          </span>
        </div>
        <textarea
          id={messageId}
          ref={messageRef}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            if (error === "feedbackTooShort") setError(null);
          }}
          rows={6}
          maxLength={MESSAGE_MAX}
          placeholder={placeholder}
          aria-invalid={error === "feedbackTooShort" || undefined}
          aria-describedby={`${countId}${error ? ` ${errorId}` : ""}`}
          className="block w-full resize-y rounded-xl bg-paper px-3.5 py-3 text-base leading-relaxed text-ink ring-1 ring-line ring-inset placeholder:text-muted focus:ring-2 focus:ring-brand focus:outline-none aria-[invalid]:ring-danger"
        />
      </div>

      <div>
        <label htmlFor={contactId} className="mb-2 block text-sm font-medium text-ink-2">
          {t("feedbackContact")}
        </label>
        <input
          id={contactId}
          type="text"
          dir="auto"
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          maxLength={CONTACT_MAX}
          autoComplete="off"
          aria-describedby={`${contactId}-hint`}
          className="block min-h-11 w-full rounded-xl bg-paper px-3.5 text-base text-ink ring-1 ring-line ring-inset focus:ring-2 focus:ring-brand focus:outline-none"
        />
        <p id={`${contactId}-hint`} className="mt-1.5 text-xs leading-relaxed text-muted">
          {t("feedbackContactHint")}
        </p>
      </div>

      {/* Honeypot: hidden from people and screen readers; bots tend to fill every field. */}
      <div aria-hidden className="absolute -start-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
        </label>
      </div>

      <div aria-live="polite" id={errorId}>
        {error ? (
          <p className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
            {t(error, { n: MESSAGE_MIN })}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
          <ShieldCheck aria-hidden className="mt-px size-4 shrink-0" />
          {t("feedbackPrivacy")}
        </p>
        <button
          type="submit"
          disabled={sending}
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-6 text-base font-semibold text-on-brand shadow-sm hover:bg-brand-strong disabled:opacity-70"
        >
          {sending ? (
            <LoaderCircle aria-hidden className="size-[18px] animate-spin" />
          ) : (
            <Send aria-hidden className="size-[18px] rtl:-scale-x-100" />
          )}
          {sending ? t("feedbackSending") : t("feedbackSend")}
        </button>
      </div>
    </form>
  );
}

function FeedbackOff() {
  const { t } = useI18n();
  return (
    <div className="rounded-2xl bg-surface-2 p-5 sm:p-6">
      <h2 className="font-semibold text-ink">{t("feedbackOff")}</h2>
      {MAKER && MAKER.links.length ? (
        <>
          <p className="mt-2 text-sm text-ink-2">{t("feedbackOffBody")}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {MAKER.links.map((l) => (
              <li key={l.url}>
                <a
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-surface px-3 text-sm font-medium text-ink-2 ring-1 ring-line ring-inset hover:bg-paper"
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
        </>
      ) : null}
    </div>
  );
}
