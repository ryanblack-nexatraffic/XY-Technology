import { CaretDown, CaretLeft, CaretRight, CaretUp } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import { PAGE_SIZE } from "@/lib/query";
import { buttonClass, cx } from "./ui";

export type Column<T> = { key: string; header: string; cell: (row: T) => ReactNode; sort?: string; align?: "right"; className?: string };

export function hrefWith(path: string, current: Record<string, string>, change: Record<string, string>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, page: "", ...change })) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

/** Server-rendered. Sorting and paging are plain links, so they work with the keyboard, back button and new tabs. */
export function DataTable<T extends { id: string | number }>({ rows, columns, caption, empty, nav }: {
  rows: T[]; columns: Column<T>[]; caption: string; empty: ReactNode;
  nav?: { path: string; query: Record<string, string>; sort?: string; page: number; total: number };
}) {
  if (!rows.length && (!nav || nav.total === 0 || nav.page === 1)) return <>{empty}</>;
  const sort = nav?.sort ?? "";
  return (
    <>
      <div className="md:overflow-x-auto">
        <table className="rt">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => {
                const active = c.sort && sort.replace(/^-/, "") === c.sort, desc = sort.startsWith("-");
                return (
                  <th key={c.key} scope="col" className={cx(c.align && "num", c.className)} aria-sort={active ? (desc ? "descending" : "ascending") : undefined}>
                    {c.sort && nav ? (
                      <Link scroll={false} href={hrefWith(nav.path, nav.query, { sort: active && desc ? c.sort : `-${c.sort}` })} className={cx("inline-flex items-center gap-1 hover:text-ink", active && "text-ink")}>
                        {c.header}{active && (desc ? <CaretDown size={11} weight="bold" aria-hidden /> : <CaretUp size={11} weight="bold" aria-hidden />)}
                      </Link>
                    ) : c.header || <span className="sr-only">Actions</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {columns.map((c) => { const v = c.cell(row); return <td key={c.key} data-label={c.header} className={cx(c.align && "num", c.className, (v === null || v === false) && "empty-cell")}>{v}</td>; })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {nav && nav.total > PAGE_SIZE && <Pager {...nav} />}
    </>
  );
}

function Pager({ path, query, page, total }: { path: string; query: Record<string, string>; page: number; total: number }) {
  const pages = Math.ceil(total / PAGE_SIZE), first = Math.min(total, (page - 1) * PAGE_SIZE + 1);
  const step = (to: number, label: string, icon: ReactNode) => (to < 1 || to > pages
    ? <span aria-disabled className={buttonClass({ size: "icon" }, "opacity-40")}>{icon}</span>
    : <Link aria-label={label} href={hrefWith(path, query, { page: to === 1 ? "" : String(to) })} className={buttonClass({ size: "icon" })}>{icon}</Link>);
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-4 border-t border-line px-4 py-3 text-[13px] text-muted">
      <span className="tabular-nums">{first} to {Math.min(total, page * PAGE_SIZE)} of {total}</span>
      <span className="flex items-center gap-2">{step(page - 1, "Previous page", <CaretLeft size={16} />)}{step(page + 1, "Next page", <CaretRight size={16} />)}</span>
    </nav>
  );
}
