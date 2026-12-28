import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContactButtons } from "@/components/features/contact";
import { EditLeadButton, LeadStageSelect, ReassignLead, type ServiceOption } from "@/components/features/leads";
import { TaskList } from "@/components/features/tasks";
import { Badge, Card, Details, LinkButton, Meter, PageHeader, Status, TextLink } from "@/components/ui";
import { isUuid } from "@/lib/query";
import { page, read } from "@/lib/session";
import { HOT_SCORE, type Lead, type Quote, type Task } from "@/lib/types";

export const metadata: Metadata = { title: "Lead" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await page("admin", "sales");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const lead = await read<Lead | null>(s.client.from("lead_list").select("*").eq("id", id).maybeSingle());
  if (!lead) notFound();
  const [quotes, tasks, customer, sales, services] = await Promise.all([
    read<Quote[]>(s.client.from("quote_list").select("*").eq("lead_id", id).order("created_at", { ascending: false })),
    read<Task[]>(s.client.from("task_list").select("*").eq("lead_id", id).order("done").order("due_on")),
    read<{ id: string; code: string }[]>(s.client.from("customers").select("id,code").eq("lead_id", id).limit(1)),
    read<{ id: string; code: string; grand_total: number }[]>(s.client.from("sales").select("id,code,grand_total").eq("lead_id", id).order("sold_at")),
    read<ServiceOption[]>(s.client.from("services").select("id,code,name,price,tax_rate,active").order("name")),
  ]);
  const admin = s.user.role === "admin", open = !["Won", "Lost"].includes(lead.stage);
  const accepted = quotes.find((q) => q.status === "Accepted" && q.unsold_count > 0);
  const saleHref = accepted ? `/quotations/${accepted.id}` : `/sales/new?lead=${lead.id}`;
  return (
    <>
      <PageHeader back={{ href: "/leads", label: "leads" }} title={<span className="flex flex-wrap items-center gap-3">{lead.name}<Status value={lead.stage} />{open && lead.score >= HOT_SCORE && <Badge tone="warn">Hot</Badge>}</span>} description={lead.code}>
        <EditLeadButton lead={lead} services={services} />
        {lead.stage !== "Lost" && <LinkButton href={`/quotations/new?lead=${lead.id}`} variant={open ? "primary" : "secondary"}>Create quotation</LinkButton>}
        {!admin && lead.stage === "Won" && <LinkButton href={saleHref} variant="primary">Create sale</LinkButton>}
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Card title="Details">
            <Details columns={3} items={[
              ["Phone", lead.phone || "None"], ["Interested in", lead.interest || "Not decided"], ["Expected value", s.format.money(lead.value)],
              ["Source", lead.source], ["Added", s.format.date(lead.created_at)], ["Customer", customer[0] ? <TextLink href={`/customers/${customer[0].id}`}>{customer[0].code}</TextLink> : "Created when the lead is won"],
            ]} />
            {lead.phone && <div className="mt-5"><ContactButtons phone={lead.phone} countryCode={s.settings.phone_country_code} name={lead.name} /></div>}
          </Card>
          <Card title="Quotations">
            {quotes.length ? <ul className="space-y-3">{quotes.map((q) => <li key={q.id} className="flex flex-wrap items-center justify-between gap-3"><span><TextLink href={`/quotations/${q.id}`} className="whitespace-nowrap">{q.code}</TextLink><span className="ml-2 text-xs text-muted">{s.format.date(q.issued_on)}</span></span><span className="flex items-center gap-3"><span className="tabular-nums">{s.format.money(q.grand_total)}</span><Status value={q.expired ? "Expired" : q.status} /></span></li>)}</ul>
              : <p className="text-muted">No quotations yet.</p>}
          </Card>
          {sales.length > 0 && <Card title="Sales"><ul className="space-y-3">{sales.map((x) => <li key={x.id} className="flex justify-between gap-3"><TextLink href={`/sales/${x.id}`} className="whitespace-nowrap">{x.code}</TextLink><span className="tabular-nums">{s.format.money(x.grand_total)}</span></li>)}</ul></Card>}
          {tasks.length > 0 && <Card title="Follow-ups"><TaskList tasks={tasks} /></Card>}
        </div>
        <div className="space-y-5">
          <Card title="Stage"><LeadStageSelect key={lead.stage} lead={lead} saleHref={saleHref} /></Card>
          <Card title="Score" description="Based on source, stage and value."><div className="mb-2 text-2xl font-semibold tabular-nums">{lead.score}<span className="text-sm font-normal text-muted"> of 100</span></div><Meter value={lead.score} label="Lead score" /></Card>
          <Card title="Owner">{admin ? <ReassignLead key={lead.owner_id} lead={lead} /> : <p>{s.memberName(lead.owner_id)}</p>}</Card>
        </div>
      </div>
    </>
  );
}
