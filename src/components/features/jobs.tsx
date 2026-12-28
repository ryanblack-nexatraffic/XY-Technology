"use client";

import { useState } from "react";
import { assignJob, completeJob, requestCorrection, setChecklist, updateJob } from "@/actions/sales";
import type { Job, Uploaded } from "@/lib/types";
import { useApp } from "../app-context";
import { FilePicker } from "../file-picker";
import { ActionButton, ConfirmButton, DialogButton, FormButtons, FormError, Input, Select, Textarea, useAction, values } from "../form";
import { Button } from "../ui";

export function AssignJob({ job, compact }: { job: Pick<Job, "id" | "code" | "assigned_to">; compact?: boolean }) {
  const { members } = useApp();
  const options = members.filter((m) => (m.role === "operations" && m.active) || m.id === job.assigned_to);
  const [to, setTo] = useState(job.assigned_to ?? "");
  if (!options.length) return <p className="text-[13px] text-muted">Add an operations member first.</p>;
  return (
    <div className={compact ? "flex items-center gap-2" : "space-y-3"}>
      <select aria-label={`Assign ${job.code}`} className="control" value={to} onChange={(e) => setTo(e.target.value)}><option value="" disabled>Choose a member</option>{options.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select>
      {to && to !== job.assigned_to && <ActionButton variant="primary" size={compact ? "sm" : "md"} busy="Saving..." action={() => assignJob({ id: job.id, member_id: to })} message={job.assigned_to ? "Job reassigned" : "Job assigned"}>{job.assigned_to ? "Reassign" : "Assign"}</ActionButton>}
    </div>
  );
}

export function UpdateJobForm({ job }: { job: Job }) {
  const { stages } = useApp();
  const { pending, error, fields, submit } = useAction();
  const [file, setFile] = useState<Uploaded | null>(null);
  const [round, setRound] = useState(0);
  const [progress, setProgress] = useState(String(job.progress));
  const choices = stages.filter((s) => !["new", "submitted"].includes(s.kind) && (!s.archived || s.id === job.stage_id));
  return (
    <form className="space-y-4" onSubmit={(e) => { const v = values(e); submit(() => updateJob({ ...v, progress, id: job.id, documents: file ? [file] : [] }), { message: "Update saved", quiet: true, then: () => { setFile(null); setRound((r) => r + 1); } }); }}>
      <Select key={`${job.stage_id}-${round}`} label="Status" name="stage_id" defaultValue={job.stage_id} error={fields.stage_id}>{choices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
      <div>
        <Input label="Progress (%)" type="number" inputMode="numeric" min={0} max={100} step={1} required value={progress} onChange={(e) => setProgress(e.target.value)} error={fields.progress} />
        <input type="range" min={0} max={100} step={5} aria-label="Progress slider" value={Number(progress) || 0} onChange={(e) => setProgress(e.target.value)} className="mt-2 h-8 w-full accent-brand" />
      </div>
      <Textarea key={`r${round}`} label="Remark" name="remark" optional maxLength={2000} />
      <FilePicker key={`f${round}`} label="Attach a document" onChange={setFile} />
      <FormError>{error}</FormError>
      <Button type="submit" variant="primary" disabled={pending} className="w-full">{pending ? "Saving..." : "Save update"}</Button>
    </form>
  );
}

function CorrectionRequest({ id, close }: { id: string; close: () => void }) {
  const { pending, error, submit } = useAction();
  return (
    <form className="space-y-4" onSubmit={(e) => { const v = values(e); submit(() => requestCorrection({ id, remark: v.remark }), { message: "Correction requested", quiet: true, then: close }); }}>
      <Textarea label="What needs to be corrected?" name="remark" required maxLength={2000} autoFocus /><FormError>{error}</FormError><FormButtons pending={pending} label="Request correction" busy="Sending" onCancel={close} />
    </form>
  );
}
export function JobActions({ job }: { job: Pick<Job, "id" | "code" | "stage_kind"> }) {
  if (job.stage_kind === "completed") return null;
  return (
    <>
      {job.stage_kind !== "correction" && <DialogButton label="Request correction" title="Request a correction" description="The sales member is asked to upload a replacement document.">{(close) => <CorrectionRequest id={job.id} close={close} />}</DialogButton>}
      <ConfirmButton variant="primary" title="Mark this job completed?" body={`${job.code} will be set to 100% and the sales member will see it as completed.`} confirm="Mark completed" message="Job completed" action={() => completeJob({ id: job.id })}>Mark completed</ConfirmButton>
    </>
  );
}

export function ChecklistSelect({ item }: { item: { id: string; label: string; status: string } }) {
  const { pending, submit } = useAction();
  const [value, setValue] = useState(item.status);
  return <select aria-label={`${item.label} status`} className="control !w-32" disabled={pending} value={pending ? value : item.status} onChange={(e) => { const status = e.target.value; setValue(status); submit(() => setChecklist({ id: item.id, status }), { message: `${item.label}: ${status.toLowerCase()}` }); }}>{["Missing", "Received", "Verified", "Rejected"].map((s) => <option key={s}>{s}</option>)}</select>;
}
