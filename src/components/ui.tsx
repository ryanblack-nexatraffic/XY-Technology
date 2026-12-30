import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

// Presentational pieces only: safe in both server and client components.

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

const BUTTON = "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-control font-medium transition active:translate-y-px disabled:translate-y-0 disabled:opacity-55";
const VARIANT = {
  primary: "bg-brand text-on-brand hover:bg-brand-hover",
  secondary: "border border-line-strong/60 bg-surface text-ink hover:border-line-strong hover:bg-sunken",
  quiet: "text-muted hover:bg-sunken hover:text-ink",
  danger: "border border-bad/50 bg-surface text-bad hover:bg-bad-soft",
  destroy: "bg-[#a92c2a] text-[#fefcfe] hover:bg-[#8f2422]",
};
const SIZE = { md: "min-h-11 px-4 text-sm sm:min-h-10", sm: "min-h-10 px-3 text-[13px] sm:min-h-8", icon: "size-11 sm:size-9" };
export type ButtonStyle = { variant?: keyof typeof VARIANT; size?: keyof typeof SIZE };
export const buttonClass = ({ variant = "secondary", size = "md" }: ButtonStyle = {}, extra?: string) => cx(BUTTON, VARIANT[variant], SIZE[size], extra);

export function Button({ variant, size, className, type = "button", ...props }: ComponentProps<"button"> & ButtonStyle) {
  return <button type={type} className={buttonClass({ variant, size }, className)} {...props} />;
}
export function LinkButton({ variant, size, className, ...props }: ComponentProps<typeof Link> & ButtonStyle) {
  return <Link className={buttonClass({ variant, size }, className as string)} {...props} />;
}

const TONES = { neutral: "bg-sunken text-muted", brand: "bg-brand-soft text-brand-ink", good: "bg-good-soft text-good", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad" };
export type Tone = keyof typeof TONES;
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", TONES[tone])}>{children}</span>;
}
const STATUS: Record<string, Tone> = {
  Won: "good", Paid: "good", Completed: "good", Approved: "good", Verified: "good", Accepted: "good", Converted: "good", Active: "good",
  Lost: "bad", Overdue: "bad", Rejected: "bad", "Correction Required": "bad", Expired: "bad",
  Pending: "warn", Partial: "warn", Missing: "warn", Today: "warn", Negotiation: "warn", "Under Review": "warn",
  "Proposal Sent": "brand", Sent: "brand", Assigned: "brand", "In Progress": "brand", Qualified: "brand", Received: "brand",
};
export const Status = ({ value }: { value: string }) => <Badge tone={STATUS[value]}>{value}</Badge>;
/** Stage names can be renamed in Settings, so their colour follows the stage's purpose. */
export function StageBadge({ name, kind, overdue }: { name: string; kind: string; overdue?: boolean }) {
  const tone: Tone = kind === "completed" ? "good" : kind === "correction" ? "bad" : kind === "review" ? "warn" : kind === "new" || kind === "submitted" ? "neutral" : "brand";
  return <span className="inline-flex flex-wrap items-center gap-1.5"><Badge tone={tone}>{name}</Badge>{overdue && <Badge tone="bad">Overdue</Badge>}</span>;
}

export function PageHeader({ title, description, children, back }: { title: ReactNode; description?: ReactNode; children?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {back && <Link href={back.href} className="no-print mb-1.5 inline-flex min-h-8 items-center text-[13px] text-muted underline-offset-4 hover:text-ink hover:underline">Back to {back.label}</Link>}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-[65ch] text-muted">{description}</p>}
      </div>
      {children && <div className="no-print flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Card({ title, description, action, children, className, flush }: { title?: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cx("min-w-0 rounded-card border border-line bg-surface shadow-card", className)}>
      {(title || action) && (
        <div className={cx("flex items-start justify-between gap-3 px-5 pt-4", flush ? "pb-3" : "pb-1")}>
          <div className="min-w-0"><h2 className="text-[15px] font-semibold">{title}</h2>{description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}</div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={flush ? "" : "p-5 pt-4"}>{children}</div>
    </section>
  );
}

/** A row of figures sharing one surface. Labels are sentences, not shouting capitals. */
export function Stats({ items, className }: { className?: string; items: { label: string; value: ReactNode; note?: ReactNode; tone?: "good" | "warn" | "bad"; href?: string }[] }) {
  const color = { good: "text-good", warn: "text-warn", bad: "text-bad" };
  return (
    <dl className={cx("grid grid-cols-2 gap-x-6 gap-y-5 rounded-card border border-line bg-surface p-5 shadow-card sm:grid-cols-[repeat(auto-fit,minmax(118px,1fr))]", className)}>
      {items.map((s) => (
        <div key={s.label} className="min-w-0">
          <dt className="text-[13px] text-muted">{s.href ? <Link href={s.href} className="underline-offset-4 hover:text-ink hover:underline">{s.label}</Link> : s.label}</dt>
          <dd className={cx("mt-0.5 text-xl font-semibold tabular-nums tracking-tight [overflow-wrap:anywhere]", s.tone && color[s.tone])}>{s.value}</dd>
          {s.note && <dd className="mt-0.5 text-xs text-muted">{s.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <p className="font-medium">{title}</p>
      {children && <p className="mt-1 max-w-[46ch] text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Details({ items, columns = 2 }: { items: [string, ReactNode][]; columns?: 1 | 2 | 3 }) {
  return (
    <dl className={cx("grid gap-x-6 gap-y-4", columns > 1 && "sm:grid-cols-2", columns === 3 && "lg:grid-cols-3")}>
      {items.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[13px] text-muted">{label}</dt><dd className="mt-0.5 [overflow-wrap:anywhere]">{value}</dd></div>)}
    </dl>
  );
}

/** Progress toward a known total. Always shown next to its number. */
export function Meter({ value, label, tone = "brand" }: { value: number; label: string; tone?: "brand" | "good" | "bad" }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-full overflow-hidden rounded-full bg-track">
      <div className={cx("h-full rounded-full", tone === "good" ? "bg-good" : tone === "bad" ? "bg-bad" : "bg-brand")} style={{ width: `${v}%` }} />
    </div>
  );
}

export function Notice({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <div className={cx("rounded-control px-4 py-3 text-[13px] leading-relaxed", tone === "neutral" ? "bg-sunken text-muted" : TONES[tone], className)}>{children}</div>;
}

export function TextLink(props: ComponentProps<typeof Link>) {
  return <Link {...props} className={cx("font-medium text-brand-ink underline-offset-4 hover:underline", props.className as string)} />;
}

export function Timeline({ items }: { items: { id: string | number; title: ReactNode; meta: ReactNode }[] }) {
  return (
    <ol className="space-y-4 border-l border-line pl-4">
      {items.map((i) => <li key={i.id}><p className="[overflow-wrap:anywhere]">{i.title}</p><p className="mt-0.5 text-xs text-muted">{i.meta}</p></li>)}
    </ol>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <div className={cx("skeleton", className)} />;
