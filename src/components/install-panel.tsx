"use client";

import { CalendarPlus, Check, ChevronDown, Copy, Download, ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SCRIPTABLE_APP_URL } from "@/lib/site";
import { useI18n } from "./i18n";

export type CopyState = "idle" | "copied" | "failed";

/** Copies text, falling back to a hidden textarea where the async clipboard API is missing. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function downloadText(text: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Shared copy action with a short-lived status, used by the panel and the phone bar. */
export function useCopy(getScript: () => string | null) {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    const script = getScript();
    if (!script) return;
    const ok = await copyText(script);
    setState(ok ? "copied" : "failed");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), ok ? 2500 : 6000);
  };
  return { state, copy };
}

interface Props {
  /** Courses are picked but the generator is still loading. */
  pending: boolean;
  script: string | null;
  error: boolean;
  copyState: CopyState;
  onCopy: () => void;
  onDownload: () => void;
  /** Courses are picked, so the calendar file can be made. */
  canCalendar: boolean;
  onCalendar: () => void;
}

export function InstallPanel({ pending, script, error, copyState, onCopy, onDownload, canCalendar, onCalendar }: Props) {
  const { t } = useI18n();
  const ready = script !== null;
  const kb = script ? (new TextEncoder().encode(script).length / 1024).toFixed(1) : "0";
  const [downloaded, setDownloaded] = useState(false);
  const [showCode, setShowCode] = useState(false);

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onCopy}
          disabled={!ready}
          className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-base font-semibold text-on-brand shadow-sm transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50"
        >
          {copyState === "copied" ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
          {copyState === "copied" ? t("copied") : t("copy")}
        </button>
        <button
          type="button"
          onClick={() => {
            onDownload();
            setDownloaded(true);
          }}
          disabled={!ready}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-base font-medium text-ink ring-1 ring-line-strong transition-colors ring-inset hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download aria-hidden className="size-5" />
          {t("download")}
        </button>
      </div>

      <div className="mt-2 min-h-5 text-sm" aria-live="polite">
        {error ? (
          <span className="text-danger">{t("generateError")}</span>
        ) : pending ? (
          <span className="text-muted">…</span>
        ) : !ready ? (
          <span className="text-muted">{t("needCourses")}</span>
        ) : copyState === "failed" ? (
          <span className="text-danger">{t("copyFailed")}</span>
        ) : copyState === "copied" ? (
          <span className="text-brand">{t("copied")}</span>
        ) : downloaded ? (
          <span className="text-muted">{t("downloaded")}</span>
        ) : (
          <span className="text-muted">{t("scriptSize", { kb })}</span>
        )}
      </div>

      <h3 className="mt-6 mb-3 text-sm font-semibold text-ink">{t("installTitle")}</h3>
      <ol className="space-y-3">
        {(["install1", "install2", "install3", "install4", "install5"] as const).map((k, i) => (
          <li key={k} className="flex gap-3 text-sm leading-relaxed text-ink-2">
            <span
              aria-hidden
              className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-ink tabular"
            >
              {i + 1}
            </span>
            <span>
              {t(k)}
              {k === "install1" ? (
                <>
                  {" "}
                  <a
                    href={SCRIPTABLE_APP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-brand underline-offset-2 hover:underline"
                  >
                    {t("getScriptable")}
                    <ExternalLink aria-hidden className="size-3.5" />
                  </a>
                </>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-5 rounded-xl bg-surface-2 px-4 py-3 text-sm leading-relaxed text-ink-2">{t("syncNote")}</p>

      <section aria-labelledby="no-app" className="mt-5 rounded-xl px-4 py-4 ring-1 ring-line ring-inset">
        <h3 id="no-app" className="flex items-center gap-2 text-sm font-semibold text-ink">
          <CalendarPlus aria-hidden className="size-4 text-brand" />
          {t("noAppTitle")}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{t("noAppBody")}</p>
        <button
          type="button"
          onClick={onCalendar}
          disabled={!canCalendar}
          className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-ink ring-1 ring-line-strong transition-colors ring-inset hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CalendarPlus aria-hidden className="size-4" />
          {t("noAppButton")}
        </button>
      </section>

      {ready ? (
        <details className="group mt-4" onToggle={(e) => setShowCode(e.currentTarget.open)}>
          <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-ink-2 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
            <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
            {t("viewScript")}
          </summary>
          {showCode ? (
          <textarea
            readOnly
            aria-label={t("scriptCode")}
            value={script}
            dir="ltr"
            spellCheck={false}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-2 h-64 w-full resize-y rounded-xl border border-line bg-surface-2 p-3 font-mono text-xs leading-relaxed text-ink-2"
          />
          ) : null}
        </details>
      ) : null}
    </div>
  );
}
