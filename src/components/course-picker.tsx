"use client";

import { AlertTriangle, CalendarPlus, Check, Plus, Search, X } from "lucide-react";
import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { searchExams } from "@/lib/exams/search";
import { coursesCount } from "@/lib/i18n/messages";
import {
  countdownFor,
  examStatus,
  formatDate,
  formatTime,
  locationOptionLabel,
  parseLocation,
  riyadhDayIndex,
  type Clock,
  type Exam,
} from "@/lib/widget/core";
import { useI18n } from "./i18n";

interface Props {
  exams: Exam[];
  selected: Exam[];
  rooms: Record<string, number>;
  maxCourses: number;
  clock: Clock;
  nowMs: number | null;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onRoom: (id: string, choice: number) => void;
  onCalendar: () => void;
}

export function CoursePicker(props: Props) {
  const { t, lang } = useI18n();
  const { exams, selected, maxCourses } = props;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const deferred = useDeferredValue(query);
  const results = useMemo(() => searchExams(exams, deferred, 30), [exams, deferred]);
  const selectedIds = useMemo(() => new Set(selected.map((e) => e.id)), [selected]);
  const listId = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const full = selected.length >= maxCourses;
  const showList = open && query.trim().length > 0;

  const toggle = (e: Exam) => {
    if (selectedIds.has(e.id)) props.onRemove(e.id);
    else if (!full) {
      props.onAdd(e.id);
      // Ready for the next course.
      setQuery("");
      setActive(0);
    }
  };

  const onKeyDown = (ev: React.KeyboardEvent<HTMLInputElement>) => {
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (ev.key === "Enter") {
      const e = results[active];
      if (showList && e) {
        ev.preventDefault();
        toggle(e);
      }
    } else if (ev.key === "Escape") {
      if (showList) setOpen(false);
      else setQuery("");
    }
  };

  const warnings = useMemo(() => findConflicts(selected), [selected]);

  return (
    <div>
      <label htmlFor={`${listId}-input`} className="mb-2 block text-sm font-medium text-ink-2">
        {t("searchLabel")}
      </label>
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 size-[18px] -translate-y-1/2 text-muted ltr:left-3.5 rtl:right-3.5"
        />
        <input
          ref={inputRef}
          id={`${listId}-input`}
          type="search"
          inputMode="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-describedby={hintId}
          aria-activedescendant={showList && results[active] ? `${listId}-${results[active].id}` : undefined}
          placeholder={t("searchPlaceholder")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className="h-12 w-full rounded-xl border border-line-strong bg-surface text-base text-ink placeholder:text-muted/80 focus:border-brand focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--focus)] ltr:pr-3 ltr:pl-11 rtl:pr-11 rtl:pl-3"
        />
        {showList ? (
          <ul
            id={listId}
            role="listbox"
            aria-label={t("searchLabel")}
            className="absolute inset-x-0 top-[calc(100%+6px)] z-30 max-h-[min(60vh,420px)] overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface p-1.5 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.25)]"
          >
            {results.length === 0 ? (
              <li className="px-3 py-4 text-sm text-muted" role="presentation">
                {t("noResults")}
              </li>
            ) : (
              results.map((e, i) => {
                const added = selectedIds.has(e.id);
                return (
                  <li
                    key={e.id}
                    id={`${listId}-${e.id}`}
                    role="option"
                    aria-selected={added}
                    aria-disabled={!added && full}
                    onMouseDown={(ev) => ev.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => toggle(e)}
                    className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ${
                      i === active ? "bg-surface-2" : ""
                    } ${!added && full ? "cursor-not-allowed opacity-50" : ""}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="ltr-token font-semibold text-ink">{e.code}</span>
                        <span className="truncate text-sm text-muted" dir="ltr">
                          {e.title}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-muted">
                        {formatDate(e.startMs, "both", lang)} · {formatTime(e.startMs, props.clock, lang)}
                      </div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                        added ? "bg-brand-soft text-brand" : "text-muted ring-1 ring-line"
                      }`}
                    >
                      {added ? <Check aria-hidden className="size-3.5" /> : <Plus aria-hidden className="size-3.5" />}
                      {added ? t("added") : t("add")}
                    </span>
                  </li>
                );
              })
            )}
          </ul>
        ) : null}
      </div>
      <p id={hintId} className="mt-2 text-xs text-muted">
        {full ? t("maxCourses", { n: maxCourses }) : t("searchHint")}
      </p>
      <p className="sr-only" aria-live="polite">
        {showList ? (results.length ? t("resultsCount", { n: results.length }) : t("noResults")) : ""}
      </p>

      <div className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-ink">
            {t("yourExams")}{" "}
            <span className="font-normal text-muted">· {coursesCount(selected.length, lang)}</span>
          </h3>
          {selected.length > 0 ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={props.onCalendar}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-2 hover:bg-surface-2"
              >
                <CalendarPlus aria-hidden className="size-4" />
                <span className="hidden sm:inline">{t("addToCalendar")}</span>
                <span className="sm:hidden">{t("addToCalendarShort")}</span>
              </button>
              <button
                type="button"
                onClick={props.onClear}
                className="min-h-9 rounded-lg px-2.5 text-xs font-medium text-muted hover:bg-surface-2 hover:text-ink"
              >
                {t("clearAll")}
              </button>
            </div>
          ) : null}
        </div>

        {warnings.length > 0 ? (
          <ul className="mb-3 space-y-2">
            {warnings.map((w) => (
              <li
                key={w.key}
                className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${
                  w.kind === "clash" ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn"
                }`}
              >
                <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>
                  {t(w.kind === "clash" ? "clash" : "sameDay", { a: isolate(w.a), b: isolate(w.b) })}
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        {selected.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">
            {t("selectedNone")}
          </p>
        ) : (
          <ol className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {selected.map((e) => (
              <SelectedRow key={e.id} exam={e} {...props} />
            ))}
          </ol>
        )}
        {selected.length > 0 ? <p className="mt-2 text-xs text-muted">{t("calendarNote")}</p> : null}
      </div>
    </div>
  );
}

function SelectedRow({ exam: e, rooms, onRemove, onRoom, clock, nowMs }: Props & { exam: Exam }) {
  const { t, lang } = useI18n();
  const options = parseLocation(e.location);
  const done = nowMs !== null && examStatus(e.startMs, nowMs) === "done";
  const cd = nowMs !== null ? countdownFor(e.startMs, nowMs, lang) : null;
  const choice = rooms[e.id] ?? -1;
  const selectId = useId();
  return (
    <li className={`flex items-start gap-3 px-4 py-3 ${done ? "opacity-60" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="ltr-token font-semibold text-ink">{e.code}</span>
          <span className="truncate text-sm text-muted" dir="ltr">
            {e.title}
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
          <span>
            {formatDate(e.startMs, "both", lang)} · <span className="tabular">{formatTime(e.startMs, clock, lang)}</span>
          </span>
          {cd ? (
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                done ? "bg-surface-2 text-muted" : "bg-brand-soft text-brand"
              }`}
            >
              {done ? t("examDone") : cd.kind === "timer" ? t("examToday") : cd.text}
            </span>
          ) : null}
        </div>
        {options.length > 1 ? (
          <div className="mt-2 flex items-center gap-2">
            <label htmlFor={selectId} className="text-xs text-muted">
              {t("room")}
            </label>
            <select
              id={selectId}
              value={choice}
              onChange={(ev) => onRoom(e.id, Number(ev.target.value))}
              className="min-h-9 max-w-full rounded-lg border border-line bg-surface px-2 text-sm text-ink"
            >
              <option value={-1}>{t("roomAll")}</option>
              {options.map((o, i) => (
                <option key={i} value={i}>
                  {o.rooms}
                  {locationOptionLabel(o, lang) ? ` (${locationOptionLabel(o, lang)})` : ""}
                </option>
              ))}
            </select>
          </div>
        ) : e.location ? (
          <div className="mt-1 text-xs text-muted">
            {t("room")}: <span className="ltr-token">{e.location}</span>
          </div>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onRemove(e.id)}
        aria-label={t("remove", { code: e.code })}
        className="-m-1 grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
      >
        <X aria-hidden className="size-[18px]" />
      </button>
    </li>
  );
}

/** Wraps a Latin course code in Unicode isolates so it keeps its place inside Arabic sentences. */
const isolate = (s: string) => `\u2068${s}\u2069`;

interface Conflict {
  key: string;
  kind: "clash" | "sameDay";
  a: string;
  b: string;
}

/** Exams at the same time are a clash; exams on the same day are a heads-up. */
export function findConflicts(exams: Exam[]): Conflict[] {
  const out: Conflict[] = [];
  for (let i = 0; i < exams.length; i++)
    for (let j = i + 1; j < exams.length; j++) {
      const a = exams[i];
      const b = exams[j];
      if (a.startMs === b.startMs) out.push({ key: `${a.id}|${b.id}`, kind: "clash", a: a.code, b: b.code });
      else if (riyadhDayIndex(a.startMs) === riyadhDayIndex(b.startMs))
        out.push({ key: `${a.id}|${b.id}`, kind: "sameDay", a: a.code, b: b.code });
    }
  return out;
}
