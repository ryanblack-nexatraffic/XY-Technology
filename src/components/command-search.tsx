"use client";

import { ArrowRight, MagnifyingGlass } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { useEffect, useState } from "react";
import { KIND_LABEL, NAV, type SearchHit } from "@/lib/nav";
import { useApp } from "./app-context";
import { cx } from "./ui";

type Row = { key: string; group: string; title: string; detail: string; href: string };

export function CommandSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay fixed inset-0 z-30 bg-[rgb(28_20_29/0.45)]" />
        <div className="pointer-events-none fixed inset-0 z-40 flex items-start justify-center p-3 pt-[10dvh]">
          <Dialog.Content aria-describedby={undefined} className="dialog-panel pointer-events-auto flex max-h-[70dvh] w-full max-w-xl flex-col overflow-hidden rounded-card bg-surface shadow-pop outline-none">
            <Dialog.Title className="sr-only">Search records and pages</Dialog.Title>
            <Panel close={() => onOpenChange(false)} />
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Panel({ close }: { close: () => void }) {
  const { user } = useApp();
  const router = useRouter();
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ q: string; rows: Row[]; error?: boolean }>({ q: "", rows: [] });
  const [at, setAt] = useState(0);
  const q = text.trim();

  useEffect(() => {
    if (q.length < 2) return;
    const stop = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: stop.signal });
        if (!r.ok) throw new Error();
        const { hits } = (await r.json()) as { hits: (SearchHit & { href: string })[] };
        setFound({ q, rows: hits.map((h) => ({ key: h.kind + h.id, group: KIND_LABEL[h.kind] ?? h.kind, title: h.title, detail: [h.code, h.detail].filter(Boolean).join(", "), href: h.href })) });
      } catch { if (!stop.signal.aborted) setFound({ q, rows: [], error: true }); }
    }, 220);
    return () => { clearTimeout(t); stop.abort(); };
  }, [q]);

  const pages: Row[] = NAV[user.role].flatMap((g) => g.items).filter((i) => i.label.toLowerCase().includes(q.toLowerCase())).slice(0, q ? 4 : 20).map((i) => ({ key: i.href, group: "Pages", title: i.label, detail: "", href: i.href }));
  const searching = q.length >= 2 && found.q !== q;
  const rows = [...(q.length >= 2 ? found.rows : []), ...pages];
  const go = (row?: Row) => { if (row) { close(); router.push(row.href); } };
  const current = Math.min(at, rows.length - 1);

  return (
    <>
      <div className="flex items-center gap-3 border-b border-line px-4">
        <MagnifyingGlass size={18} className="shrink-0 text-muted" aria-hidden />
        <input autoFocus value={text} role="combobox" aria-expanded aria-controls="search-results" aria-activedescendant={rows[current] ? `hit-${current}` : undefined} aria-label="Search records and pages" placeholder="Name, phone, record number or service"
          className="h-14 w-full bg-transparent text-base outline-none" onChange={(e) => { setText(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setAt(Math.min(current + 1, rows.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(current - 1, 0)); }
            else if (e.key === "Enter") { e.preventDefault(); if (!searching) go(rows[current]); }
          }} />
      </div>
      <div id="search-results" role="listbox" aria-label="Results" className={cx("overflow-y-auto p-2 transition-opacity", searching && "opacity-60")}>
        {rows.map((r, i) => (
          <div key={r.key}>
            {(i === 0 || rows[i - 1].group !== r.group) && <p className="px-3 pb-1 pt-2 text-xs text-muted">{r.group}</p>}
            <div id={`hit-${i}`} role="option" aria-selected={i === current} onPointerMove={() => setAt(i)} onClick={() => go(r)} className={cx("flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3 py-1.5", i === current && "bg-sunken")}>
              <span className="min-w-0 flex-1"><span className="block truncate">{r.title}</span>{r.detail && <span className="block truncate text-xs text-muted">{r.detail}</span>}</span>
              {i === current && <ArrowRight size={14} className="text-muted" aria-hidden />}
            </div>
          </div>
        ))}
        {!searching && q.length >= 2 && !found.rows.length && <p className="px-3 py-4 text-[13px] text-muted" role="status">{found.error ? "Search is not available right now. Please try again." : `No records match "${q}".`}</p>}
      </div>
    </>
  );
}
