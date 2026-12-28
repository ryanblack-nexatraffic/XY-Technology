"use client";

import { ArrowCounterClockwise, Check, PencilSimple, Plus, Trash } from "@phosphor-icons/react";
import { deleteTask, saveTask, setTaskDone } from "@/actions/crm";
import type { Task } from "@/lib/types";
import { useApp } from "../app-context";
import { ActionButton, ConfirmButton, DialogButton, FormButtons, FormError, Input, Select, useAction, values } from "../form";
import { Status, TextLink } from "../ui";

function TaskForm({ task, close }: { task?: Task; close: () => void }) {
  const { user, members, today } = useApp();
  const { pending, error, fields, submit } = useAction();
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { const v = values(e); submit(() => saveTask({ ...v, id: task?.id }), { message: task ? "Task updated" : "Task added", quiet: true, then: close }); }}>
      <Input label="Title" name="title" defaultValue={task?.title} required maxLength={200} error={fields.title} className="sm:col-span-2" autoFocus />
      <Select label="Type" name="type" defaultValue={task?.type ?? "Call"}>{["Call", "Meeting", "Follow-up"].map((t) => <option key={t}>{t}</option>)}</Select>
      <Input label="Due" name="due_on" type="date" defaultValue={task?.due_on ?? today} required error={fields.due_on} />
      {user.role === "admin" && <Select label="Assigned to" name="assigned_to" defaultValue={task?.assigned_to ?? user.id} className="sm:col-span-2">{members.filter((m) => (m.active && m.role !== "operations") || m.id === task?.assigned_to).map((m) => <option key={m.id} value={m.id}>{m.full_name}{m.id === user.id ? " (you)" : ""}</option>)}</Select>}
      <div className="space-y-3 sm:col-span-2"><FormError>{error}</FormError><FormButtons pending={pending} label={task ? "Save changes" : "Add task"} onCancel={close} /></div>
    </form>
  );
}
export function NewTaskButton() {
  return <DialogButton variant="primary" icon={<Plus size={16} weight="bold" />} label="Add task" title="Add task">{(close) => <TaskForm close={close} />}</DialogButton>;
}
export function DoneButton({ task }: { task: Task }) {
  return (
    <ActionButton size="sm" ariaLabel={`${task.done ? "Reopen" : "Mark done"}: ${task.title}`} busy="Saving..." action={() => setTaskDone({ id: task.id, done: !task.done })} message={task.done ? "Task reopened" : "Task completed"}>
      {task.done ? <><ArrowCounterClockwise size={14} />Reopen</> : <><Check size={14} weight="bold" />Done</>}
    </ActionButton>
  );
}
export function TaskActions({ task }: { task: Task }) {
  return (
    <span className="flex items-center justify-end gap-1">
      <DoneButton task={task} />
      <DialogButton variant="quiet" size="icon" icon={<PencilSimple size={16} />} label="" ariaLabel={`Edit ${task.title}`} title="Edit task">{(close) => <TaskForm task={task} close={close} />}</DialogButton>
      <ConfirmButton variant="quiet" size="icon" ariaLabel={`Delete ${task.title}`} title="Delete this task?" body={`"${task.title}" will be removed for good.`} confirm="Delete task" message="Task deleted" action={() => deleteTask({ id: task.id })}><Trash size={16} /></ConfirmButton>
    </span>
  );
}
export function TaskList({ tasks, showOwner }: { tasks: Task[]; showOwner?: boolean }) {
  const { format, memberName } = useApp();
  return (
    <ul className="space-y-3">
      {tasks.map((t) => (
        <li key={t.id} className="flex items-center justify-between gap-3">
          <span className="min-w-0"><span className="block [overflow-wrap:anywhere]">{t.title}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">{format.date(t.due_on)}<Status value={t.state} />{showOwner && memberName(t.assigned_to)}{t.lead_id && <TextLink href={`/leads/${t.lead_id}`}>{t.lead_name}</TextLink>}</span></span>
          <DoneButton task={t} />
        </li>
      ))}
    </ul>
  );
}
