"use client";

import { useState } from "react";
import { useApp } from "./app-context";
import { cx } from "./ui";

/** One series, one hue. Every value is reachable by pointer, keyboard and screen reader. */
export function MonthColumns({ data }: { data: { month: string; amount: number }[] }) {
  const { format } = useApp();
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.amount), 1), last = data.length - 1, shown = at ?? last;
  return (
    <figure>
      <figcaption className="mb-4 flex items-baseline gap-2" aria-live="polite">
        <span className="text-2xl font-semibold tabular-nums tracking-tight">{format.money(data[shown].amount)}</span>
        <span className="text-[13px] text-muted">{format.monthLong(data[shown].month)}</span>
      </figcaption>
      <div className="grid h-40 items-end gap-1 border-b border-line" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }} onPointerLeave={() => setAt(null)}>
        {data.map((d, i) => (
          <button key={d.month} type="button" aria-label={`${format.monthLong(d.month)}: ${format.money(d.amount)}`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)} className="flex h-full cursor-default items-end justify-center rounded-control">
            <span className={cx("w-full max-w-6 rounded-t-[4px] transition-colors", i === shown ? "bg-brand" : "bg-brand/40")} style={{ height: d.amount ? `max(3px, ${(d.amount / max) * 100}%)` : "1px" }} />
          </button>
        ))}
      </div>
      <div className="mt-1.5 grid gap-1 text-center text-[11px] text-muted" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }} aria-hidden>
        {data.map((d, i) => <span key={d.month} className={cx(i % 2 !== last % 2 && "max-sm:invisible")}>{format.month(d.month)}</span>)}
      </div>
    </figure>
  );
}

/** Ranked amounts. The number is always printed, so the bar is support, not the only carrier. */
export function RankedBars({ data, share }: { data: { name: string; amount: number; count: number }[]; share?: boolean }) {
  const { format } = useApp();
  const max = Math.max(...data.map((d) => d.amount), 1), total = data.reduce((a, d) => a + d.amount, 0);
  return (
    <ul className="space-y-4">
      {data.map((d) => (
        <li key={d.name}>
          <div className="mb-1.5 flex items-baseline justify-between gap-4">
            <span className="min-w-0 [overflow-wrap:anywhere]">{d.name} <span className="text-xs text-muted">{d.count} {d.count === 1 ? "sale" : "sales"}</span></span>
            <span className="shrink-0 tabular-nums">{format.money(d.amount)}{share && total > 0 && <span className="ml-2 inline-block w-9 text-right text-xs text-muted">{Math.round((d.amount / total) * 100)}%</span>}</span>
          </div>
          <div className="h-2 rounded-r-[4px] bg-brand" style={{ width: `max(2px, ${(d.amount / max) * 100}%)` }} />
        </li>
      ))}
    </ul>
  );
}
