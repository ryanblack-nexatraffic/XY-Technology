"use client";

import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { buttonClass, cx } from "./ui";

type Choice = { name: string; label: string; options: { value: string; label: string }[] };

/** Search and filters live in the address, so a filtered list can be bookmarked and shared. */
export function Filters({ search, choices = [], keep = [] }: { search?: string; choices?: Choice[]; keep?: string[] }) {
  const router = useRouter(), path = usePathname(), current = useSearchParams();
  const [pending, start] = useTransition();
  const [text, setText] = useState(current.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const go = (change: Record<string, string>) => {
    const next = new URLSearchParams(current);
    for (const [k, v] of Object.entries(change)) if (v) next.set(k, v); else next.delete(k);
    next.delete("page");
    start(() => router.replace(next.size ? `${path}?${next}` : path, { scroll: false }));
  };
  const active = ["q", ...choices.map((c) => c.name)].some((k) => current.get(k));
  const clear = () => {
    setText("");
    const next = new URLSearchParams();
    for (const k of ["sort", ...keep]) if (current.get(k)) next.set(k, current.get(k)!);
    start(() => router.replace(next.size ? `${path}?${next}` : path, { scroll: false }));
  };

  return (
    <div className={cx("no-print flex flex-wrap items-center gap-2 px-4 py-3 transition-opacity", pending && "opacity-70")} role="search" aria-busy={pending}>
      {search && (
        <div className="relative w-full sm:w-72">
          <MagnifyingGlass size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" aria-label={search} placeholder={search} value={text} className="control !pl-9"
            onChange={(e) => { setText(e.target.value); clearTimeout(timer.current); const v = e.target.value.trim(); timer.current = setTimeout(() => go({ q: v }), 300); }} />
        </div>
      )}
      {choices.map((c) => (
        <select key={c.name} aria-label={c.label} className="control !w-auto max-w-full flex-1 sm:flex-none" value={current.get(c.name) ?? ""} onChange={(e) => go({ [c.name]: e.target.value })}>
          <option value="">{c.label}: all</option>
          {c.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ))}
      {active && <button type="button" onClick={clear} className={buttonClass({ variant: "quiet", size: "sm" })}><X size={14} />Clear</button>}
    </div>
  );
}
