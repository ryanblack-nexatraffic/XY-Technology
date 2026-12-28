import { ArrowSquareOut } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { SchemeButton, SchemeSwitch } from "@/components/features/catalogue";
import { Filters } from "@/components/filters";
import { Badge, buttonClass, Card, Details, Empty, Notice, PageHeader } from "@/components/ui";
import { matchAny, params, type Search } from "@/lib/query";
import { page, read } from "@/lib/session";
import type { Scheme } from "@/lib/types";

export const metadata: Metadata = { title: "Government Schemes" };

export default async function SchemesPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin");
  const { get } = await params(searchParams);
  const text = get("q"), type = get("type"), status = get("status");
  let q = s.client.from("schemes").select("*");
  if (text) q = q.or(matchAny(["code", "name", "description", "eligibility"], text));
  if (type) q = q.eq("type", type);
  if (status) q = q.eq("active", status === "Active");
  const list = await read<Scheme[]>(q.order("active", { ascending: false }).order("name").limit(300));
  return (
    <>
      <PageHeader title="Government Schemes" description="A reference for the schemes your team helps customers apply for."><SchemeButton /></PageHeader>
      <Notice tone="warn" className="mb-5">Scheme benefits are not guaranteed, and rules change. Always check the official source before advising a customer.</Notice>
      <Card flush className="mb-5"><Filters search="Search schemes" choices={[{ name: "type", label: "Type", options: ["Loan", "Subsidy", "Credit Support", "Grant", "Other"].map((v) => ({ value: v, label: v })) }, { name: "status", label: "Status", options: ["Active", "Inactive"].map((v) => ({ value: v, label: v })) }]} />
        {!list.length && (text || type || status ? <Empty title="No schemes match these filters">Try a different search, or clear the filters.</Empty> : <Empty title="No schemes yet" action={<SchemeButton />}>Add the schemes you support, with their official links.</Empty>)}</Card>
      <ul className="grid gap-5 xl:grid-cols-2">
        {list.map((x) => (
          <li key={x.id} className="min-w-0 rounded-card border border-line bg-surface p-5 shadow-card">
            <div className="flex items-start justify-between gap-4"><div className="min-w-0"><h2 className="text-[15px] font-semibold [overflow-wrap:anywhere]">{x.name}</h2><p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">{x.code}<Badge tone="brand">{x.type}</Badge></p></div><SchemeSwitch scheme={{ id: x.id, name: x.name, active: x.active }} /></div>
            {x.description && <p className="mt-3 text-muted">{x.description}</p>}
            <div className="mt-4"><Details items={[["Eligibility", x.eligibility || "Not recorded"], ["Benefit", x.benefit || "Not recorded"], ["Documents needed", x.documents || "Not recorded"], ["Service fee", `${s.format.money(x.fee)}, plus ${x.tax_rate}% tax`]]} /></div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><span className="text-[13px] text-muted">{x.verified_on ? `Last checked ${s.format.date(x.verified_on)}` : "Not checked yet"}</span><span className="flex gap-2">{x.link && <a href={x.link} target="_blank" rel="noopener noreferrer" className={buttonClass({ size: "sm" })}>Official page<ArrowSquareOut size={14} /></a>}<SchemeButton scheme={x} /></span></div>
          </li>
        ))}
      </ul>
    </>
  );
}
