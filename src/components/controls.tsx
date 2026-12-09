"use client";

import { useId } from "react";

/** A labelled group of mutually exclusive options built on native radio inputs. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel,
  size = "md",
}: {
  label: string;
  value: T;
  options: { value: T; label: React.ReactNode; disabled?: boolean; title?: string }[];
  onChange: (v: T) => void;
  hideLabel?: boolean;
  size?: "sm" | "md";
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? "sr-only" : "mb-2 text-sm font-medium text-ink-2"}>{label}</legend>
      <div className="flex rounded-xl bg-surface-2 p-1 ring-1 ring-line ring-inset">
        {options.map((o) => (
          <label
            key={o.value}
            title={o.title}
            className={`relative flex min-w-0 flex-1 cursor-pointer items-center justify-center rounded-lg text-center font-medium transition-colors select-none has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-45 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--focus)] ${
              size === "sm" ? "min-h-9 px-2 text-[13px]" : "min-h-10 px-3 text-sm"
            } ${
              value === o.value
                ? "bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)] ring-1 ring-line"
                : "text-muted hover:text-ink"
            }`}
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={o.value}
              checked={value === o.value}
              disabled={o.disabled}
              onChange={() => onChange(o.value)}
            />
            <span className="truncate">{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** An accessible on/off switch (a checkbox with the switch role). */
export function Switch({
  label,
  checked,
  onChange,
  description,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  description?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 py-1.5">
      <label htmlFor={id} className={`min-w-0 cursor-pointer ${disabled ? "opacity-50" : ""}`}>
        <span className="block text-sm font-medium text-ink">{label}</span>
        {description ? <span className="mt-0.5 block text-xs text-muted">{description}</span> : null}
      </label>
      <span className="relative inline-flex shrink-0">
        <input
          id={id}
          type="checkbox"
          role="switch"
          aria-checked={checked}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer absolute inset-0 z-10 h-full w-full cursor-pointer appearance-none rounded-full disabled:cursor-not-allowed"
        />
        <span
          aria-hidden
          className="h-7 w-12 rounded-full bg-line-strong transition-colors peer-checked:bg-brand peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] peer-disabled:opacity-50"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ltr:left-1 rtl:right-1 ltr:peer-checked:translate-x-5 rtl:peer-checked:-translate-x-5"
        />
      </span>
    </div>
  );
}

export function StepHeading({ n, title, id, aside }: { n: number; title: string; id: string; aside?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <span
        aria-hidden
        className="grid size-7 shrink-0 place-items-center rounded-full border border-brand/40 text-[13px] font-semibold text-brand tabular"
      >
        {n}
      </span>
      <h2 id={id} className="text-lg font-semibold tracking-tight text-ink sm:text-xl">
        {title}
      </h2>
      {aside ? <div className="ms-auto">{aside}</div> : null}
    </div>
  );
}

export function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-5 first:border-t-0 first:pt-0">
      <h3 className="mb-3 text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
      {children}
    </section>
  );
}
