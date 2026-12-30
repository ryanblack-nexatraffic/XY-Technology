"use client";

import { Slider } from "radix-ui";
import { useState } from "react";
import { assignJob, completeJob, requestCorrection, setChecklist, updateJob } from "@/actions/sales";
import type { Job, Uploaded } from "@/lib/types";
import { useApp } from "../app-context";
import { useConfirm } from "../confirm";
import { FilePicker } from "../file-picker";
import { ActionButton, DialogButton, Form, FormButtons, FormError, Input, Select, Textarea, useAction, values } from "../form";
import { Picker } from "../pickers";
import { Button } from "../ui";

export function AssignJob({ job, compact }: { job: Pick<Job, "id" | "code" | "assigned_to">; compact?: boolean }) {
  const { members, memberName } = useApp();
  const options = members.filter((m) => (m.role === "operations" && m.active) || m.id === job.assigned_to);
  const [to, setTo] = useState(job.assigned_to ?? "");
  if (!options.length) return <p className="text-[13px] text-muted">Add an operations member first.</p>;
  return (
    <div className={compact ? "flex items-center gap-2" : "space-y-3"}>
      <Picker aria-label={`Assign ${job.code}`} value={to} onValue={setTo} placeholder="Choose a member" options={options.map((m) => ({ value: m.id, label: m.full_name }))} />
      {to && to !== job.assigned_to && <ActionButton variant="primary" size={compact ? "sm" : "md"} busy="Saving..." ask={job.assigned_to ? { title: `Reassign to ${memberName(to)}?`, body: `${memberName(job.assigned_to)} loses access to ${job.code} and its documents.`, confirm: "Reassign" } : { tone: "primary", title: `Assign to ${memberName(to)}?`, body: `They can open ${job.code} and its documents straight away. The expected completion date is set from today.`, confirm: "Assign job" }} action={() => assignJob({ id: job.id, member_id: to })} message={job.assigned_to ? "Job reassigned" : "Job assigned"}>{job.assigned_to ? "Reassign" : "Assign"}</ActionButton>}
    </div>
  );
}

export function UpdateJobForm({ job }: { job: Job }) {
  const { stages } = useApp();
  const { pending, error, fields, submit } = useAction();
  const confirm = useConfirm();
  const [file, setFile] = useState<Uploaded | null>(null);
  const [round, setRound] = useState(0);
  const [progress, setProgress] = useState(String(job.progress));
  const choices = stages.filter((s) => !["new", "submitted"].includes(s.kind) && (!s.archived || s.id === job.stage_id));
  return (
    <Form className="space-y-4" onSubmit={async (e) => {
      const v = values(e), next = stages.find((s) => s.id === v.stage_id);
      if (next && next.id !== job.stage_id && ["completed", "correction"].includes(next.kind) && !(await confirm(next.kind === "completed"
        ? { tone: "primary", title: "Mark this job completed?", body: `${job.code} will be set to 100% and the sales member will see it as completed.`, confirm: "Mark completed" }
        : { title: "Request a correction?", body: "The sales member is asked to upload a replacement document. Explain what is needed in the remark.", confirm: "Request correction" }))) return;
      submit(() => updateJob({ ...v, progress, id: job.id, documents: file ? [file] : [] }), { message: "Update saved", quiet: true, then: () => { setFile(null); setRound((r) => r + 1); } });
    }}>
      <Select key={`${job.stage_id}-${round}`} label="Status" name="stage_id" defaultValue={job.stage_id} error={fields.stage_id} required placeholder="Choose a status" options={choices.map((s) => ({ value: s.id, label: s.name }))} />
      <div>
        <Input label="Progress (%)" type="number" inputMode="numeric" min={0} max={100} step={1} required value={progress} onChange={(e) => setProgress(e.target.value)} error={fields.progress} />
        <Slider.Root min={0} max={100} step={5} value={[Math.max(0, Math.min(100, Number(progress) || 0))]} onValueChange={([n]) => setProgress(String(n))} className="relative mt-2 flex h-11 w-full touch-none select-none items-center sm:h-8">
          <Slider.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-track"><Slider.Range className="absolute h-full rounded-full bg-brand" /></Slider.Track>
          <Slider.Thumb aria-label="Progress slider" className="block size-5 cursor-grab rounded-full border-2 border-brand bg-surface shadow-card active:cursor-grabbing" />
        </Slider.Root>
      </div>
      <Textarea key={`r${round}`} label="Remark" name="remark" optional maxLength={2000} />
      <FilePicker key={`f${round}`} label="Attach a document" onChange={setFile} />
      <FormError>{error}</FormError>
      <Button type="submit" variant="primary" disabled={pending} className="w-full">{pending ? "Saving..." : "Save update"}</Button>
    </Form>
  );
}

function CorrectionRequest({ id, close }: { id: string; close: () => void }) {
  const { pending, error, submit } = useAction();
  return (
    <Form className="space-y-4" onSubmit={(e) => { const v = values(e); submit(() => requestCorrection({ id, remark: v.remark }), { message: "Correction requested", quiet: true, then: close }); }}>
      <Textarea label="What needs to be corrected?" name="remark" required maxLength={2000} autoFocus /><FormError>{error}</FormError><FormButtons pending={pending} label="Request correction" busy="Sending" onCancel={close} />
    </Form>
  );
}
export function JobActions({ job }: { job: Pick<Job, "id" | "code" | "stage_kind"> }) {
  if (job.stage_kind === "completed") return null;
  return (
    <>
      {job.stage_kind !== "correction" && <DialogButton label="Request correction" title="Request a correction" description="The sales member is asked to upload a replacement document.">{(close) => <CorrectionRequest id={job.id} close={close} />}</DialogButton>}
      <ActionButton variant="primary" ask={{ tone: "primary", title: "Mark this job completed?", body: `${job.code} will be set to 100% and the sales member will see it as completed.`, confirm: "Mark completed" }} message="Job completed" action={() => completeJob({ id: job.id })}>Mark completed</ActionButton>
    </>
  );
}

export function ChecklistSelect({ item }: { item: { id: string; label: string; status: string } }) {
  const { pending, submit } = useAction();
  const [value, setValue] = useState(item.status);
  return <Picker aria-label={`${item.label} status`} className="!w-32 shrink-0" disabled={pending} value={pending ? value : item.status} options={["Missing", "Received", "Verified", "Rejected"]} onValue={(status) => { setValue(status); submit(() => setChecklist({ id: item.id, status }), { message: `${item.label}: ${status.toLowerCase()}` }); }} />;
}
