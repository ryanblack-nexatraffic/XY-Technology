import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DocumentList } from "@/components/features/documents";
import { AssignJob, ChecklistSelect, JobActions, UpdateJobForm } from "@/components/features/jobs";
import { Card, Details, LinkButton, Meter, PageHeader, StageBadge, Status, Timeline } from "@/components/ui";
import { isUuid } from "@/lib/query";
import { page, read } from "@/lib/session";
import type { Doc, Job } from "@/lib/types";

export const metadata: Metadata = { title: "Job" };

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await page();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const j = await read<Job | null>(s.client.from("job_list").select("*").eq("id", id).maybeSingle());
  if (!j) notFound();
  if (s.user.role === "sales") redirect(`/sales/${j.sale_id}`);
  const [docs, checklist, remarks, events] = await Promise.all([
    read<Doc[]>(s.client.from("documents").select("*").eq("sale_id", j.sale_id).order("created_at")),
    read<{ id: string; label: string; status: string }[]>(s.client.from("job_checklist").select("id,label,status").eq("job_id", id).order("position")),
    read<{ id: string; body: string; author_name: string; created_at: string }[]>(s.client.from("job_remarks").select("*").eq("job_id", id).order("created_at", { ascending: false }).limit(50)),
    read<{ id: number; event: string; actor_name: string; created_at: string }[]>(s.client.from("job_events").select("*").eq("job_id", id).order("id", { ascending: false }).limit(100)),
  ]);
  const f = s.format, admin = s.user.role === "admin", mine = !admin;
  return (
    <>
      <PageHeader back={{ href: "/operations", label: admin ? "operations" : "my work" }} title={<span className="flex flex-wrap items-center gap-3">{j.service_name}<StageBadge name={j.stage} kind={j.stage_kind} overdue={j.overdue} /></span>} description={j.code}>
        {admin && <LinkButton href={`/sales/${j.sale_id}`}>Open sale</LinkButton>}{mine && <JobActions job={{ id: j.id, code: j.code, stage_kind: j.stage_kind }} />}
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Card title="Job details">
            <Details columns={3} items={[["Service code", j.service_code], ["Sale", j.sale_code], ["Sold on", f.date(j.sold_at)], ["Sales member", s.memberName(j.sales_owner_id)], ["Assigned to", s.memberName(j.assigned_to)], ["Expected completion", j.due_on ? f.date(j.due_on) : "Set when assigned"]]} />
            <div className="mt-5"><div className="mb-1.5 flex justify-between text-[13px]"><span className="text-muted">Progress</span><span className="tabular-nums">{j.progress}%</span></div><Meter value={j.progress} label="Progress" /></div>
          </Card>
          <Card title="Checklist" description={mine ? "Update each item as you receive and verify it." : undefined}>
            {checklist.length ? <ul className="space-y-3">{checklist.map((c) => <li key={c.id} className="flex items-center justify-between gap-4"><span>{c.label}</span>{mine ? <ChecklistSelect item={c} /> : <Status value={c.status} />}</li>)}</ul> : <p className="text-muted">This job has no checklist.</p>}
          </Card>
          <Card title="Documents from sales"><DocumentList documents={docs.filter((d) => d.origin !== "operations")} empty="No documents were attached to the sale." /></Card>
          <Card title="Documents from operations"><DocumentList documents={docs.filter((d) => d.origin === "operations")} empty="Nothing uploaded yet." /></Card>
          {remarks.length > 0 && <Card title="Remarks"><Timeline items={remarks.map((r) => ({ id: r.id, title: r.body, meta: `${r.author_name}, ${f.dateTime(r.created_at)}` }))} /></Card>}
        </div>
        <div className="space-y-5">
          {admin && <Card title="Assignment"><AssignJob key={j.assigned_to} job={j} /></Card>}
          {mine && <Card title="Update this job"><UpdateJobForm key={`${j.stage_id}-${j.progress}`} job={j} /></Card>}
          <Card title="Activity"><Timeline items={events.map((e) => ({ id: e.id, title: e.event, meta: `${e.actor_name}, ${f.dateTime(e.created_at)}` }))} /></Card>
        </div>
      </div>
    </>
  );
}
