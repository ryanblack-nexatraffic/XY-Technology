import { DownloadSimple } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { RankedBars } from "@/components/charts";
import { PrintButton } from "@/components/features/print";
import { RangePicker } from "@/components/features/range";
import { buttonClass, Card, Empty, Notice, PageHeader, Stats } from "@/components/ui";
import { round } from "@/lib/calc";
import { params, type Search } from "@/lib/query";
import { readRange } from "@/lib/range";
import { page, read } from "@/lib/session";

export const metadata: Metadata = { title: "Reports" };
type Row = { name: string; amount: number; count: number };

export default async function ReportsPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin");
  const { get } = await params(searchParams);
  const range = readRange(s, get);
  const r = await read<{ count: number; total: number; by_service: Row[]; by_method: Row[] }>(s.client.rpc("sales_report", { p_from: range.from, p_to: range.to }));
  const q = new URLSearchParams({ ...(range.from && { from: range.from }), ...(range.to && { to: range.to }) }).toString();
  const file = (kind: string, label: string) => <a href={`/api/export/${kind}${q ? `?${q}` : ""}`} className={buttonClass()}><DownloadSimple size={16} />{label}</a>;
  return (
    <>
      <PageHeader title="Reports" description={range.label}>{file("sales", "Sales CSV")}{file("expenses", "Expenses CSV")}<PrintButton /></PageHeader>
      <RangePicker range={range.key} from={get("from")} to={get("to")} />
      {range.backwards && <Notice tone="bad" className="mb-5">The start date is after the end date, so nothing is shown.</Notice>}
      {!r.count ? <Card flush><Empty title="No sales in this period">Choose a longer period, or come back after the first sale.</Empty></Card> : (
        <>
          <Stats className="mb-5" items={[{ label: "Sales", value: r.count }, { label: "Revenue", value: s.format.money(r.total) }, { label: "Average sale", value: s.format.money(round(r.total / r.count, s.settings.money_decimals ?? 0)) }]} />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Card title="Revenue by service"><RankedBars data={r.by_service} share /></Card>
            <Card title="Revenue by payment method" description="Grouped by the method chosen when the sale was made." className="lg:self-start"><RankedBars data={r.by_method} share /></Card>
          </div>
        </>
      )}
    </>
  );
}
