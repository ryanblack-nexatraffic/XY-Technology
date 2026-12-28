import type { Metadata } from "next";
import { PrintButton } from "@/components/features/print";
import { RangePicker } from "@/components/features/range";
import { Card, cx, Notice, PageHeader, TextLink } from "@/components/ui";
import { profit } from "@/lib/calc";
import { params, type Search } from "@/lib/query";
import { readRange } from "@/lib/range";
import { page, read } from "@/lib/session";

export const metadata: Metadata = { title: "Profit & Loss" };
type Report = { sales: { gross: number; taxable: number; tax: number; discounts: number; count: number }; expenses: { approved: number; approved_net: number; pending: number; count: number }; by_category: { name: string; gross: number; net: number }[] };

export default async function ProfitLossPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin");
  const { get } = await params(searchParams);
  const range = readRange(s, get), incl = s.settings.pnl_includes_tax, f = s.format, tax = s.settings.tax_label ?? "tax";
  const r = await read<Report>(s.client.rpc("profit_and_loss", { p_from: range.from, p_to: range.to }));
  const p = profit(r.sales, r.expenses, incl);
  const row = (label: string, value: number, style?: "strong" | "sub") => <div className={cx("flex items-baseline justify-between gap-4", style === "strong" && "border-t border-line pt-3 font-semibold", style === "sub" && "text-[13px] text-muted")}><dt>{label}</dt><dd className="tabular-nums">{f.money(value)}</dd></div>;
  return (
    <>
      <PageHeader title="Profit & Loss" description={range.label}><PrintButton /></PageHeader>
      <RangePicker range={range.key} from={get("from")} to={get("to")} />
      {range.backwards && <Notice tone="bad" className="mb-5">The start date is after the end date, so nothing is shown.</Notice>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <Card className="lg:self-start">
          <p className="text-[13px] text-muted">{p.result < 0 ? "Net loss" : "Net profit"}</p>
          <p className={cx("mt-1 text-4xl font-semibold tabular-nums tracking-tight [overflow-wrap:anywhere]", p.result < 0 && "text-bad")}>{f.money(p.result)}</p>
          <p className="mt-2 text-muted">{p.revenue ? `${p.margin.toFixed(1)}% margin on ${f.money(p.revenue)} revenue` : "No revenue in this period"}</p>
          <p className="mt-5 border-t border-line pt-4 text-[13px] text-muted">Profit is revenue minus approved expenses, both {incl ? "including" : "excluding"} {tax}. <TextLink href="/settings" className="no-print">Change in Settings</TextLink></p>
        </Card>
        <Card title="Statement" description={`${r.sales.count} ${r.sales.count === 1 ? "sale" : "sales"} and ${r.expenses.count} ${r.expenses.count === 1 ? "expense" : "expenses"}`}>
          <dl className="space-y-3">
            {row(`Revenue (${incl ? "including" : "excluding"} ${tax})`, p.revenue)}
            {row("Taxable sales, after discounts", r.sales.taxable, "sub")}{row(`${tax} collected`, r.sales.tax, "sub")}{row("Discounts given", r.sales.discounts, "sub")}
            {row(`Approved expenses (${incl ? "including" : "excluding"} ${tax})`, p.expenses)}
            {r.by_category.map((c) => <div key={c.name}>{row(c.name, incl ? c.gross : c.net, "sub")}</div>)}
            {row(p.result < 0 ? "Net loss" : "Net profit", p.result, "strong")}
          </dl>
          {r.expenses.pending > 0 && <Notice tone="warn" className="mt-5">{f.money(r.expenses.pending)} of expenses are waiting for approval and are not counted. <TextLink href="/expenses?status=Pending">Review them</TextLink></Notice>}
        </Card>
      </div>
    </>
  );
}
