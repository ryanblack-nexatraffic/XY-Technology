"use client";

import { CalendarBlank, CaretDown, CaretLeft, CaretRight, Check, MagnifyingGlass, Plus } from "@phosphor-icons/react";
import { Popover } from "radix-ui";
import { useContext, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useApp } from "./app-context";
import { FormErrors } from "./form-context";
import { buttonClass, cx } from "./ui";

export type Option = { value: string; label: string; detail?: string };
type Aria = { id?: string; "aria-label"?: string; "aria-invalid"?: boolean; "aria-describedby"?: string };

const POPUP = "dialog-overlay z-50 rounded-card border border-line bg-surface shadow-pop outline-none";
/** Returns the focus to the field, unless a choice has just opened a question. */
const giveBack = (field: HTMLElement | null) => { if (!document.querySelector("[role=alertdialog]")) field?.focus(); };
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export type PickerProps = Aria & {
  options: readonly (string | Option)[]; value?: string; defaultValue?: string; onValue?: (value: string) => void;
  name?: string; required?: boolean; disabled?: boolean; placeholder?: string; className?: string;
  /** Text on the closed control, when it should differ from the chosen option's own label. */
  display?: (chosen?: Option) => ReactNode;
  /** Lets the member type a value that is not on the list. */
  create?: boolean;
};

/** Our own select menu: keyboard, touch and screen reader friendly, with a search box once the list is long. */
export function Picker({ options, value, defaultValue = "", onValue, name, required, disabled, placeholder = "Choose", className, display, create, id: givenId, ...aria }: PickerProps) {
  const ownId = useId(), id = givenId ?? ownId, listId = `${id}-list`;
  const [inner, setInner] = useState(defaultValue), current = value ?? inner;
  const [open, setOpen] = useState(false), [query, setQuery] = useState(""), [at, setAt] = useState(0);
  const { clear } = useContext(FormErrors);
  const button = useRef<HTMLButtonElement>(null), list = useRef<HTMLDivElement>(null), search = useRef<HTMLInputElement>(null);
  const typed = useRef({ text: "", time: 0 });

  const all = useMemo(() => options.map((o): Option => (typeof o === "string" ? { value: o, label: o } : o)), [options]);
  const chosen = all.find((o) => o.value === current) ?? (current ? { value: current, label: current } : undefined);
  const searchable = create || all.length > 8;
  const words = plain(query).split(/\s+/).filter(Boolean);
  const shown = words.length ? all.filter((o) => { const text = plain(`${o.label} ${o.detail ?? ""} ${o.value}`); return words.every((w) => text.includes(w)); }) : all;
  const fresh = create && query.trim() && !all.some((o) => plain(o.label) === plain(query.trim())) ? query.trim() : "";
  const count = shown.length + (fresh ? 1 : 0), active = Math.min(at, count - 1);

  const show = (text = "") => { setQuery(text); setAt(text ? 0 : Math.max(0, all.findIndex((o) => o.value === current))); setOpen(true); };
  const hide = () => setOpen(false);
  const choose = (i: number) => {
    const next = i < shown.length ? shown[i]?.value : fresh;
    if (next === undefined) return;
    hide(); clear(id);
    if (next === current) return;
    setInner(next); onValue?.(next);
  };
  useEffect(() => { if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" }); }, [open, active, listId]);

  /** Typing the first letters of a choice jumps to it, as people expect from a menu. */
  const jump = (key: string, now: number) => {
    const t = typed.current;
    t.text = now - t.time > 700 ? key : t.text + key; t.time = now;
    const same = [...t.text].every((c) => c === t.text[0]), text = plain(same ? t.text[0] : t.text), start = same ? active + 1 : active;
    const order = shown.map((_, i) => (i + start) % shown.length), hit = order.find((i) => plain(shown[i].label).startsWith(text));
    if (hit !== undefined) setAt(hit);
  };
  const onListKey = (e: KeyboardEvent) => {
    const to: Record<string, number> = { ArrowDown: Math.min(active + 1, count - 1), ArrowUp: Math.max(active - 1, 0), PageDown: Math.min(active + 8, count - 1), PageUp: Math.max(active - 8, 0), ...(e.target !== search.current && { Home: 0, End: count - 1 }) };
    if (e.key in to) { e.preventDefault(); setAt(Math.max(0, to[e.key])); }
    else if (e.key === "Enter" || (e.key === " " && e.target !== search.current)) { e.preventDefault(); choose(active); }
    else if (e.key === "Tab") { e.preventDefault(); hide(); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.target !== search.current) {
      if (searchable) { e.preventDefault(); setQuery(query + e.key); setAt(0); search.current?.focus(); } else jump(e.key, e.timeStamp);
    }
  };

  return (
    <Popover.Root modal open={open} onOpenChange={(o) => (o ? show() : hide())}>
      <Popover.Trigger asChild>
        <button ref={button} type="button" role="combobox" id={id} disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} aria-required={required || undefined} data-value={current} {...aria}
          className={cx("control flex items-center gap-2 text-left", className)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); show(); }
            else if (/^[\p{L}\p{N}]$/u.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); if (searchable) show(e.key); else { show(); jump(e.key, e.timeStamp); } }
          }}>
          <span className={cx("min-w-0 flex-1 truncate", !current && !chosen && "text-muted")}>{display ? display(chosen) : chosen?.label ?? placeholder}</span>
          <CaretDown size={14} weight="bold" aria-hidden className={cx("shrink-0 text-muted transition-transform", open && "rotate-180")} />
        </button>
      </Popover.Trigger>
      <input type="hidden" name={name} value={current} disabled={disabled} data-required={required || undefined} data-for={id} data-message="Choose an option." />
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} collisionPadding={12} aria-label={aria["aria-label"] ?? "Choices"} onKeyDown={onListKey}
          // On touch screens the list comes first, so the keyboard does not cover it.
          onOpenAutoFocus={(e) => { e.preventDefault(); document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "center" }); (searchable && matchMedia("(pointer: fine)").matches ? search.current : list.current)?.focus(); }}
          onCloseAutoFocus={(e) => { e.preventDefault(); giveBack(button.current); }} data-owner={id}
          className={cx(POPUP, "flex max-h-[min(340px,var(--radix-popover-content-available-height))] w-max min-w-[max(var(--radix-popover-trigger-width),160px)] max-w-[min(420px,calc(100vw-24px))] flex-col overflow-hidden")}>
          {searchable && (
            <div className="flex shrink-0 items-center gap-2 border-b border-line px-3">
              <MagnifyingGlass size={16} aria-hidden className="shrink-0 text-muted" />
              <input ref={search} type="text" role="combobox" aria-expanded aria-controls={listId} aria-autocomplete="list" aria-activedescendant={count ? `${listId}-${active}` : undefined} aria-label={create ? "Search or type a new one" : "Search the list"} placeholder={create ? "Search or type a new one" : "Search"}
                autoComplete="off" maxLength={80} value={query} onChange={(e) => { setQuery(e.target.value); setAt(0); }} className="h-11 w-full min-w-0 bg-transparent text-base outline-none sm:h-10 sm:text-sm" />
            </div>
          )}
          <div ref={list} id={listId} role="listbox" tabIndex={-1} aria-activedescendant={count ? `${listId}-${active}` : undefined} className="overflow-y-auto overscroll-contain p-1.5 outline-none">
            {shown.map((o, i) => (
              <div key={o.value} id={`${listId}-${i}`} role="option" aria-selected={o.value === current} data-value={o.value} onPointerMove={() => i !== active && setAt(i)} onClick={() => choose(i)}
                className={cx("flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-control px-3 py-1.5 text-sm sm:min-h-9", i === active && "bg-sunken", o.value === current && "font-medium text-brand-ink")}>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{o.label}{o.detail && <span className="block text-xs font-normal text-muted">{o.detail}</span>}</span>
                {o.value === current && <Check size={15} weight="bold" aria-hidden className="shrink-0" />}
              </div>
            ))}
            {fresh && (
              <div id={`${listId}-${shown.length}`} role="option" aria-selected={false} onPointerMove={() => setAt(shown.length)} onClick={() => choose(shown.length)} className={cx("flex min-h-11 cursor-pointer select-none items-center gap-2.5 rounded-control px-3 py-1.5 text-sm sm:min-h-9", active === shown.length && "bg-sunken")}>
                <Plus size={15} aria-hidden className="shrink-0 text-muted" /><span className="min-w-0 [overflow-wrap:anywhere]">Add &quot;{fresh}&quot;</span>
              </div>
            )}
            {!count && <p role="status" className="px-3 py-4 text-[13px] text-muted">{query ? "Nothing on the list matches." : create ? "Type to add the first one." : "This list is empty."}</p>}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

// Dates are plain "2026-12-28" strings, worked out in UTC so no time zone can shift the day.
const parts = (iso: string) => iso.split("-").map(Number) as [number, number, number];
const isoOf = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => { const [y, m, d] = parts(iso); return isoOf(y, m, d + n); };
const addMonths = (iso: string, n: number) => { const [y, m, d] = parts(iso), last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate(); return isoOf(y, m + n, Math.min(d, last)); };
const valid = (iso?: string) => !!iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso)) && addDays(iso, 0) === iso;
const utc = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" });
const MONTH = utc({ month: "long", year: "numeric" }), LONG = utc({ weekday: "long", day: "numeric", month: "long", year: "numeric" });

export type DatePickerProps = Aria & { name?: string; value?: string; defaultValue?: string; onValue?: (iso: string) => void; min?: string; max?: string; required?: boolean; className?: string };

/** Our own calendar. Arrow keys move by day and week, Page Up and Page Down by month. */
export function DatePicker({ name, value, defaultValue = "", onValue, min, max, required, className, id: givenId, ...aria }: DatePickerProps) {
  const { format, today, settings } = useApp();
  const ownId = useId(), id = givenId ?? ownId;
  const [inner, setInner] = useState(defaultValue), raw = value ?? inner, current = valid(raw) ? raw : "";
  const [open, setOpen] = useState(false), [day, setDay] = useState(today), [months, setMonths] = useState(false);
  const { clear } = useContext(FormErrors);
  const button = useRef<HTMLButtonElement>(null), grid = useRef<HTMLDivElement>(null);
  const [year, month] = parts(day);
  const allowed = (iso: string) => (!min || iso >= min) && (!max || iso <= max);
  const clamp = (iso: string) => (min && iso < min ? min : max && iso > max ? max : iso);

  const show = () => { setDay(clamp(current || today)); setMonths(false); setOpen(true); };
  const hide = () => setOpen(false);
  const choose = (iso: string) => { if (iso && !allowed(iso)) return; hide(); clear(id); if (iso !== raw) { setInner(iso); onValue?.(iso); } };
  const keepFocus = useRef(false);
  const move = (iso: string) => { keepFocus.current = true; setDay(clamp(iso)); };
  useEffect(() => { if (open && keepFocus.current) { keepFocus.current = false; grid.current?.querySelector<HTMLElement>("[data-day][tabindex='0']")?.focus(); } }, [open, day, months]);

  const week = useMemo(() => {
    try { const l = new Intl.Locale(settings.number_locale) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } }; return (l.getWeekInfo?.() ?? l.weekInfo)?.firstDay ?? 1; } catch { return 1; }
  }, [settings.number_locale]);
  const first = isoOf(year, month, 1), lead = (new Date(`${first}T00:00:00Z`).getUTCDay() - (week % 7) + 7) % 7;
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i - lead));
  const rows = [0, 1, 2, 3, 4, 5].map((r) => days.slice(r * 7, r * 7 + 7)).filter((r) => r.some((d) => d.startsWith(first.slice(0, 7))));
  const step = (n: number) => setDay(clamp(addMonths(day, months ? n * 12 : n)));
  const blocked = (n: number) => { const target = addMonths(first, months ? n * 12 : n); return n < 0 ? !!min && (months ? target.slice(0, 4) < min.slice(0, 4) : target.slice(0, 7) < min.slice(0, 7)) : !!max && (months ? target.slice(0, 4) > max.slice(0, 4) : target.slice(0, 7) > max.slice(0, 7)); };
  const icon = buttonClass({ variant: "quiet", size: "icon" });

  const onGridKey = (e: KeyboardEvent) => {
    const at = days.indexOf(day) % 7;
    const to: Record<string, string> = { ArrowLeft: addDays(day, -1), ArrowRight: addDays(day, 1), ArrowUp: addDays(day, -7), ArrowDown: addDays(day, 7), Home: addDays(day, -at), End: addDays(day, 6 - at), PageUp: addMonths(day, e.shiftKey ? -12 : -1), PageDown: addMonths(day, e.shiftKey ? 12 : 1) };
    if (e.key in to) { e.preventDefault(); move(to[e.key]); }
  };

  return (
    <Popover.Root modal open={open} onOpenChange={(o) => (o ? show() : hide())}>
      <Popover.Trigger asChild>
        <button ref={button} type="button" id={id} data-value={current} {...aria} className={cx("control flex items-center gap-2 text-left", className)}>
          <span className={cx("min-w-0 flex-1 truncate", !current && "text-muted")}>{current ? format.date(current) : "Choose a date"}</span>
          <CalendarBlank size={16} aria-hidden className="shrink-0 text-muted" />
        </button>
      </Popover.Trigger>
      <input type="hidden" name={name} value={raw} data-required={required || undefined} data-for={id} data-message="Choose a date." />
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} collisionPadding={12} aria-label="Calendar" onCloseAutoFocus={(e) => { e.preventDefault(); giveBack(button.current); }} data-owner={id}
          onOpenAutoFocus={(e) => { e.preventDefault(); grid.current?.querySelector<HTMLElement>("[data-day][tabindex='0']")?.focus(); }}
          className={cx(POPUP, "max-h-[var(--radix-popover-content-available-height)] w-[min(320px,calc(100vw-24px))] overflow-y-auto p-3")}>
          <div className="mb-2 flex items-center justify-between gap-1">
            <button type="button" className={icon} disabled={blocked(-1)} onClick={() => step(-1)} aria-label={months ? "Previous year" : "Previous month"}><CaretLeft size={16} /></button>
            <button type="button" onClick={() => setMonths(!months)} aria-expanded={months} aria-label={`${months ? year : MONTH.format(Date.parse(first))}, choose another month`} className={buttonClass({ variant: "quiet", size: "sm" }, "!text-ink")}><span aria-live="polite">{months ? year : MONTH.format(Date.parse(first))}</span><CaretDown size={12} weight="bold" aria-hidden className={cx("text-muted transition-transform", months && "rotate-180")} /></button>
            <button type="button" className={icon} disabled={blocked(1)} onClick={() => step(1)} aria-label={months ? "Next year" : "Next month"}><CaretRight size={16} /></button>
          </div>
          {months ? (
            <div className="grid grid-cols-3 gap-1.5">
              {Array.from({ length: 12 }, (_, i) => {
                const start = isoOf(year, i + 1, 1), end = addDays(addMonths(start, 1), -1), off = (!!min && end < min) || (!!max && start > max), on = i + 1 === month;
                return <button key={i} type="button" disabled={off} aria-pressed={on} onClick={() => { move(addMonths(day, i + 1 - month)); setMonths(false); }} className={cx("min-h-11 rounded-control text-[13px] transition-colors disabled:opacity-40", on ? "bg-brand text-on-brand" : "enabled:hover:bg-sunken")}>{utc({ month: "short" }).format(Date.parse(start))}</button>;
              })}
            </div>
          ) : (
            <div ref={grid} role="grid" aria-label={MONTH.format(Date.parse(first))} onKeyDown={onGridKey}>
              <div role="row" className="grid grid-cols-7">{rows[0].map((d) => <span key={d} role="columnheader" aria-label={utc({ weekday: "long" }).format(Date.parse(d))} className="grid h-8 place-items-center text-xs text-muted">{utc({ weekday: "short" }).format(Date.parse(d)).slice(0, 2)}</span>)}</div>
              {rows.map((r) => (
                <div key={r[0]} role="row" className="grid grid-cols-7">
                  {r.map((d) => {
                    const inside = d.startsWith(first.slice(0, 7)), on = d === current;
                    return <span key={d} role="gridcell" aria-selected={on} className="grid place-items-center">{inside && <button type="button" data-day={d} tabIndex={d === day ? 0 : -1} disabled={!allowed(d)} aria-label={LONG.format(Date.parse(d))} aria-current={d === today ? "date" : undefined} onClick={() => choose(d)}
                      className={cx("size-10 rounded-control text-[13px] tabular-nums transition-colors disabled:opacity-35 sm:size-9", on ? "bg-brand font-medium text-on-brand" : d === today ? "bg-brand-soft font-medium text-brand-ink" : "enabled:hover:bg-sunken")}>{parts(d)[2]}</button>}</span>;
                  })}
                </div>
              ))}
            </div>
          )}
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
            <button type="button" disabled={!allowed(today)} onClick={() => choose(today)} className={buttonClass({ variant: "quiet", size: "sm" }, "!text-brand-ink")}>Today</button>
            {!required && current && <button type="button" onClick={() => choose("")} className={buttonClass({ variant: "quiet", size: "sm" })}>Clear</button>}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
