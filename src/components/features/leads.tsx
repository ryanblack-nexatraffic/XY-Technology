"use client";

import { PencilSimple, Plus } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition, type DragEvent } from "react";
import { toast } from "sonner";
import { changeLeadStage, createLead, reassignLead, updateLead, type LeadCreated, type StageMoved } from "@/actions/crm";
import { HOT_SCORE, LEAD_STAGES, type Lead, type Service } from "@/lib/types";
import { useApp } from "../app-context";
import { useConfirm, type Ask } from "../confirm";
import { ActionButton, Dialog, DialogButton, Form, FormButtons, FormError, Input, Select, useAction, values } from "../form";
import { Picker } from "../pickers";
import { Badge, Button, cx, LinkButton } from "../ui";

export type ServiceOption = Pick<Service, "id" | "code" | "name" | "price" | "tax_rate" | "active">;

function LeadForm({ lead, services, close }: { lead?: Lead; services: ServiceOption[]; close: () => void }) {
  const { user, names, members } = useApp();
  const router = useRouter();
  const { pending, error, fields, submit, reset } = useAction();
  const [value, setValue] = useState(lead ? String(lead.value) : "");
  const [typed, setTyped] = useState(!!lead);
  const [draft, setDraft] = useState<Record<string, string> | null>(null); // what was typed, kept while the duplicate notice is shown
  const start = (key: "name" | "phone" | "source" | "service_id") => draft?.[key] ?? lead?.[key] ?? "";
  const [duplicate, setDuplicate] = useState<{ input: Record<string, string>; found: NonNullable<LeadCreated["duplicate"]> } | null>(null);
  const sources = names("lead_source");
  if (lead && !sources.includes(lead.source)) sources.push(lead.source);

  const add = (input: Record<string, string>, force: boolean) => submit(() => createLead({ ...input, force }), { quiet: true, then: (r) => {
    if (r.duplicate) { setDraft(input); return setDuplicate({ input, found: r.duplicate }); }
    toast.success(`${r.code} added${r.owner ? ` for ${r.owner}` : ""}`);
    close(); router.push(`/leads/${r.id}`);
  } });

  if (duplicate) {
    const { found, input } = duplicate;
    return (
      <div className="space-y-4">
        <p>{found.visible
          ? <>There is already a {found.kind} with this phone number or name: <strong className="font-medium">{found.name}</strong> ({found.code}){found.owner ? `, looked after by ${found.owner}` : ""}.</>
          : <>This {found.kind} already belongs to another team member. Please ask your Admin before going further.</>}</p>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => { setDuplicate(null); reset(); }}>Back to form</Button>
          {user.role === "admin" && <Button variant="primary" disabled={pending} onClick={() => add(input, true)}>{pending ? "Saving..." : "Create anyway"}</Button>}
        </div>
      </div>
    );
  }
  return (
    <Form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
      const v = values(e);
      if (lead) submit(() => updateLead({ ...v, id: lead.id }), { message: "Lead updated", quiet: true, then: close });
      else add(v, false);
    }}>
      <Input label="Name" name="name" defaultValue={start("name")} required maxLength={160} error={fields.name} className="sm:col-span-2" autoFocus />
      <Input label="Phone" name="phone" type="tel" defaultValue={start("phone")} optional error={fields.phone} />
      <Select label="Source" name="source" defaultValue={start("source")} required error={fields.source} placeholder="Choose a source" options={sources} />
      <Select label="Interested in" name="service_id" defaultValue={start("service_id")} optional className="sm:col-span-2" error={fields.service_id}
        options={[{ value: "", label: "Not decided yet" }, ...services.filter((s) => s.active || s.id === lead?.service_id).map((s) => ({ value: s.id, label: s.name, detail: s.code }))]}
        onValue={(id) => { const s = services.find((x) => x.id === id); if (s && !typed) setValue(String(s.price)); }} />
      <Input label="Expected value" name="value" type="number" inputMode="decimal" min={0} step="any" value={value} onChange={(e) => { setValue(e.target.value); setTyped(true); }} optional error={fields.value} />
      {user.role === "admin" && !lead && (
        <Select label="Owner" name="owner_id" defaultValue={draft?.owner_id ?? ""} hint="Automatic follows your assignment rule." options={[{ value: "", label: "Automatic" }, ...members.filter((m) => m.role === "sales" && m.active).map((m) => ({ value: m.id, label: m.full_name }))]} />
      )}
      <div className="space-y-3 sm:col-span-2"><FormError>{error}</FormError><FormButtons pending={pending} label={lead ? "Save changes" : "Add lead"} onCancel={close} /></div>
    </Form>
  );
}
export function NewLeadButton({ services }: { services: ServiceOption[] }) {
  return <DialogButton variant="primary" icon={<Plus size={16} weight="bold" />} label="Add lead" title="Add lead">{(close) => <LeadForm services={services} close={close} />}</DialogButton>;
}
export function EditLeadButton({ lead, services }: { lead: Lead; services: ServiceOption[] }) {
  return <DialogButton icon={<PencilSimple size={16} />} label="Edit" title={`Edit ${lead.code}`}>{(close) => <LeadForm lead={lead} services={services} close={close} />}</DialogButton>;
}

/** Shown when a deal is won: what the system created and what to do next. */
export function WonDialog({ won, onClose, saleHref }: { won: StageMoved | null; onClose: () => void; saleHref: string | null }) {
  return (
    <Dialog open={!!won} onOpenChange={(o) => !o && onClose()} title="Deal won">
      {won && (
        <div className="space-y-4">
          <p>{won.customer ? <>The customer record <strong className="font-medium">{won.customer}</strong> is ready.</> : "The deal is marked as won."}{won.task && <> A follow-up task was added for {won.mine ? "you" : won.owner}.</>}</p>
          <p className="text-muted">{won.mine ? "Create the sale to send the work to operations." : `${won.owner} can now create the sale from their account.`}</p>
          <div className="flex justify-end gap-2"><Button onClick={onClose}>{won.mine ? "Later" : "Done"}</Button>{won.mine && saleHref && <LinkButton variant="primary" href={saleHref}>Create sale</LinkButton>}</div>
        </div>
      )}
    </Dialog>
  );
}

/** Winning, losing and reopening a deal have consequences, so they are confirmed. Other moves are not. */
function stageQuestion(name: string, from: string, to: string): Ask | null {
  if (to === "Won") return { tone: "primary", title: "Mark this deal as won?", body: `${name} becomes a customer, and the owner can create the sale.`, confirm: "Mark won" };
  if (to === "Lost") return { title: "Mark this lead as lost?", body: `${name} leaves the open pipeline. You can move it back later.`, confirm: "Mark lost" };
  if (from === "Won" || from === "Lost") return { title: "Reopen this lead?", body: `${name} is marked as ${from.toLowerCase()}. It will return to the pipeline as ${to}.`, confirm: "Reopen lead" };
  return null;
}

export function LeadStageSelect({ lead, saleHref }: { lead: Pick<Lead, "id" | "stage" | "name">; saleHref: string }) {
  const { pending, submit } = useAction();
  const [won, setWon] = useState<StageMoved | null>(null);
  const [choice, setChoice] = useState(lead.stage);
  const confirm = useConfirm();
  const move = async (stage: string) => {
    const question = stageQuestion(lead.name, lead.stage, stage);
    if (question && !(await confirm(question))) return;
    setChoice(stage); submit(() => changeLeadStage({ id: lead.id, stage }), { message: `Moved to ${stage}`, then: (r) => r.won && setWon(r) });
  };
  return (
    <>
      <Picker aria-label={`Stage for ${lead.name}`} disabled={pending} value={pending ? choice : lead.stage} onValue={move} options={LEAD_STAGES} />
      <WonDialog won={won} onClose={() => setWon(null)} saleHref={saleHref} />
    </>
  );
}

export function ReassignLead({ lead }: { lead: Lead }) {
  const { members, memberName } = useApp();
  const [to, setTo] = useState(lead.owner_id);
  return (
    <div className="space-y-3">
      <Picker aria-label="Lead owner" value={to} onValue={setTo} options={members.filter((m) => (m.role === "sales" && m.active) || m.id === lead.owner_id).map((m) => ({ value: m.id, label: m.full_name }))} />
      {to !== lead.owner_id && <ActionButton variant="primary" className="w-full" ask={{ tone: "primary", title: `Give this lead to ${memberName(to)}?`, body: `${memberName(lead.owner_id)} will no longer see it. Open quotations and follow-ups move with the lead.`, confirm: "Change owner" }} action={() => reassignLead({ id: lead.id, owner_id: to })} message="Owner changed">Change owner</ActionButton>}
    </div>
  );
}

export type BoardColumn = { stage: string; total: number; leads: Lead[] };

/** The order the server uses, so a moved card lands where it will stay. */
const asListed = (a: Lead, b: Lead) => b.score - a.score || b.created_at.localeCompare(a.created_at);

/** Drag a card between stages, or use the menu on the card (keyboard and touch). */
export function LeadBoard({ columns }: { columns: BoardColumn[] }) {
  const { format, memberName, user } = useApp();
  const [, start] = useTransition();
  const [over, setOver] = useState<string | null>(null);
  const [won, setWon] = useState<{ result: StageMoved; id: string } | null>(null);
  const [shown, move] = useOptimistic(columns, (now, m: { id: string; stage: string }) => {
    const lead = now.flatMap((c) => c.leads).find((l) => l.id === m.id);
    if (!lead) return now;
    return now.map((c) => c.stage === lead.stage ? { ...c, total: c.total - 1, leads: c.leads.filter((l) => l.id !== m.id) } : c.stage === m.stage ? { ...c, total: c.total + 1, leads: [...c.leads, { ...lead, stage: m.stage }].sort(asListed) } : c);
  });
  const confirm = useConfirm();
  const change = async (id: string, from: string, stage: string) => {
    if (from === stage) return;
    const question = stageQuestion(columns.flatMap((c) => c.leads).find((l) => l.id === id)?.name ?? "This lead", from, stage);
    if (question && !(await confirm(question))) return;
    start(async () => {
      move({ id, stage });
      try {
        const r = await changeLeadStage({ id, stage });
        if (!r.ok) toast.error(r.error);
        else if (r.data.won) setWon({ result: r.data, id });
        else toast.success(`Moved to ${stage}`);
      } catch { toast.error("We could not reach the server. The lead was not moved."); }
    });
  };
  const drop = (e: DragEvent, stage: string) => {
    e.preventDefault(); setOver(null);
    const [id, from] = e.dataTransfer.getData("text/plain").split("|");
    if (id && from) void change(id, from, stage);
  };
  return (
    <>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0" role="group" aria-label="Pipeline board">
        {shown.map((c) => (
          <section key={c.stage} aria-label={`${c.stage}, ${c.total}`} onDragOver={(e) => { e.preventDefault(); setOver(c.stage); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }} onDrop={(e) => drop(e, c.stage)}
            className={cx("flex w-[270px] shrink-0 snap-start flex-col rounded-card p-2 transition-colors", over === c.stage ? "bg-brand-soft" : "bg-sunken")}>
            <h2 className="flex items-center justify-between px-2 pb-2 pt-1 text-[13px] font-medium">{c.stage}<span className="tabular-nums text-muted">{c.total}</span></h2>
            <ul className="flex min-h-24 flex-col gap-2">
              {c.leads.map((l) => (
                <li key={l.id} draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", `${l.id}|${l.stage}`); e.dataTransfer.effectAllowed = "move"; }} className="cursor-grab rounded-[10px] border border-line bg-surface p-3 shadow-card active:cursor-grabbing">
                  <div className="flex items-start justify-between gap-2"><Link draggable={false} href={`/leads/${l.id}`} className="min-w-0 font-medium underline-offset-4 [overflow-wrap:anywhere] hover:underline">{l.name}</Link>{l.score >= HOT_SCORE && !["Won", "Lost"].includes(l.stage) && <Badge tone="warn">Hot</Badge>}</div>
                  {l.interest && <p className="mt-0.5 truncate text-[13px] text-muted">{l.interest}</p>}
                  <p className="mt-2 flex items-baseline justify-between gap-2 text-[13px]"><span className="tabular-nums">{format.money(l.value)}</span><span className="text-xs text-muted">Score {l.score}</span></p>
                  {user.role === "admin" && <p className="mt-1 text-xs text-muted">{memberName(l.owner_id)}</p>}
                  <Picker aria-label={`Move ${l.name}`} className="mt-2.5 !min-h-10 !py-1 !text-[13px] sm:!min-h-8" value={l.stage} onValue={(stage) => change(l.id, l.stage, stage)} options={LEAD_STAGES} />
                </li>
              ))}
              {!c.leads.length && <li className="px-2 py-6 text-center text-[13px] text-muted">No leads</li>}
              {c.total > c.leads.length && <li className="px-2 py-2 text-center text-[13px]"><Link className="text-brand-ink underline-offset-4 hover:underline" href={`/leads?view=list&stage=${encodeURIComponent(c.stage)}`}>See all {c.total}</Link></li>}
            </ul>
          </section>
        ))}
      </div>
      <WonDialog won={won?.result ?? null} onClose={() => setWon(null)} saleHref={won ? `/sales/new?lead=${won.id}` : null} />
    </>
  );
}
