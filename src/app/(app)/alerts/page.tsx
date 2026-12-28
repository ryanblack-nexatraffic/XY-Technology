import type { Metadata } from "next";
import { hrefWith } from "@/components/data-table";
import { ToggleSwitch } from "@/components/features/toggles";
import { Segmented } from "@/components/segmented";
import { Badge, Card, Empty, PageHeader, TextLink, type Tone } from "@/components/ui";
import { params, type Search } from "@/lib/query";
import { ALERTS } from "@/lib/rules";
import { page, read } from "@/lib/session";

export const metadata: Metadata = { title: "Alerts" };
type Alert = { key: string; severity: string; record_kind: string; record_id: string; code: string; detail: string | null; amount: number | null; happened_at: string };
const TONE: Record<string, Tone> = { danger: "bad", warn: "warn", good: "good", info: "brand" };
const LIMIT = 200;

export default async function AlertsPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin");
  const { get } = await params(searchParams);
  const all = await read<Alert[]>(s.client.rpc("alert_feed", { p_limit: LIMIT }));
  const type = get("type"), list = type ? all.filter((a) => a.key === type) : all;
  const href = (a: Alert) => (a.record_kind === "job" ? `/operations/${a.record_id}` : a.record_kind === "sale" ? `/sales/${a.record_id}` : a.record_kind === "expense" ? `/expenses?q=${encodeURIComponent(a.code)}` : `/members?q=${encodeURIComponent(a.code)}`);
  const kinds = Object.keys(ALERTS).filter((k) => all.some((a) => a.key === k) || k === type);
  return (
    <>
      <PageHeader title="Alerts" description="What is happening across the company right now." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card flush className="lg:self-start">
          {all.length > 0 && <div className="px-3 pt-3"><Segmented label="Alert type" items={[{ href: "/alerts", label: "All", count: all.length, active: !type }, ...kinds.map((k) => ({ href: hrefWith("/alerts", {}, { type: k }), label: ALERTS[k].label, count: all.filter((a) => a.key === k).length, active: type === k }))]} /></div>}
          {list.length ? <ul className="py-2">{list.map((a) => (
            <li key={`${a.key}-${a.record_id}`} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-5 py-3">
              <span className="min-w-0 flex-1 basis-60"><TextLink href={href(a)}>{a.code}</TextLink>{(a.detail || a.amount !== null) && <span className="block text-[13px] text-muted [overflow-wrap:anywhere]">{[a.detail, a.amount !== null && s.format.money(a.amount)].filter(Boolean).join(", ")}</span>}</span>
              <span className="flex items-center gap-3"><Badge tone={TONE[a.severity]}>{ALERTS[a.key]?.label ?? a.key}</Badge><span className="text-xs text-muted">{s.format.date(a.happened_at)}</span></span>
            </li>
          ))}</ul> : <Empty title="No alerts right now">New sales, overdue work and pending payments show up here as they happen.</Empty>}
          {all.length === LIMIT && <p className="px-5 pb-4 text-[13px] text-muted">Showing the latest {LIMIT} alerts.</p>}
        </Card>
        <Card title="Choose your alerts"><ul className="space-y-4">{Object.entries(ALERTS).map(([k, a]) => <li key={k} className="flex items-start justify-between gap-4"><span><span className="block text-[13px] font-medium">{a.label}</span><span className="block text-xs text-muted">{a.detail}</span></span><ToggleSwitch kind="alert" name={k} label={a.label} on={s.settings.alerts[k] !== false} /></li>)}</ul></Card>
      </div>
    </>
  );
}
