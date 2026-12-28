import Link from "next/link";
import { cx } from "./ui";

/** Switches between views of the same page. Each view has its own address. */
export function Segmented({ items, label }: { label: string; items: { href: string; label: string; active: boolean; count?: number }[] }) {
  return (
    <nav aria-label={label} className="no-print -mx-1 flex max-w-full gap-1 overflow-x-auto px-1 py-1">
      {items.map((i) => (
        <Link key={i.href} href={i.href} scroll={false} aria-current={i.active ? "page" : undefined}
          className={cx("inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-control px-3 text-[13px] font-medium transition-colors sm:min-h-8", i.active ? "bg-brand-soft text-brand-ink" : "text-muted hover:bg-sunken hover:text-ink")}>
          {i.label}{i.count !== undefined && <span className="tabular-nums opacity-75">{i.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
