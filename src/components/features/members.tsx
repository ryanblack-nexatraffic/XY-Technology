"use client";

import { Copy, DotsThree, Plus } from "@phosphor-icons/react";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { toast } from "sonner";
import { createMember, removeMember, resetPassword, setMemberActive, updateMember } from "@/actions/admin";
import { ROLE_LABEL, type Profile, type Role } from "@/lib/types";
import { useApp } from "../app-context";
import { useConfirm, useConfirmedAction } from "../confirm";
import { Dialog, Form, FormButtons, FormError, Input, Select, useAction, values } from "../form";
import { Button, buttonClass, Notice } from "../ui";

const ROLE_DETAIL: Record<Role, string> = { admin: "Everything, including finances and settings", sales: "Own leads, quotations, customers and sales", operations: "Assigned jobs, without prices or customer details" };
type Login = { email: string; password: string };

function MemberForm({ member, close, created }: { member?: Profile; close: () => void; created: (l: Login) => void }) {
  const { pending, error, fields, submit } = useAction();
  const confirm = useConfirm();
  const [role, setRole] = useState<Role>(member?.role ?? "sales");
  return (
    <Form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
      const v = values(e);
      if (role === "admin" && member?.role !== "admin" && !(await confirm({ title: "Give full Admin access?", body: `${v.full_name} will see all finances, manage members and change every setting.`, confirm: "Give access" }))) return;
      if (member && role !== "admin" && role !== member.role && !(await confirm({ title: `Change the role to ${ROLE_LABEL[role]}?`, body: `${member.full_name} loses the ${ROLE_LABEL[member.role]} pages straight away and sees the ${ROLE_LABEL[role]} pages instead.`, confirm: "Change role" }))) return;
      if (member && v.email.trim().toLowerCase() !== member.email.toLowerCase() && !(await confirm({ title: "Change the sign-in email?", body: `${member.full_name} must use ${v.email.trim()} from the next sign-in.`, confirm: "Change email" }))) return;
      if (member) submit(() => updateMember({ ...v, id: member.id }), { message: "Member updated", quiet: true, then: close });
      else submit(() => createMember(v), { quiet: true, then: created });
    }}>
      <Input label="Full name" name="full_name" defaultValue={member?.full_name} required maxLength={100} error={fields.full_name} className="sm:col-span-2" autoFocus />
      <Input label="Email" name="email" type="email" defaultValue={member?.email} required error={fields.email} hint="Used to sign in. No email is sent." className="sm:col-span-2" autoComplete="off" />
      <Select label="Role" name="role" value={role} onValue={(r) => setRole(r as Role)} error={fields.role} options={(Object.keys(ROLE_LABEL) as Role[]).map((r) => ({ value: r, label: ROLE_LABEL[r], detail: ROLE_DETAIL[r] }))} display={(o) => o?.label} />
      {role === "sales" && <Input label="Monthly sales target" name="monthly_target" type="number" inputMode="decimal" min={0} step="any" defaultValue={member?.monthly_target ?? 0} error={fields.monthly_target} />}
      <div className="space-y-3 sm:col-span-2"><FormError>{error}</FormError><FormButtons pending={pending} label={member ? "Save changes" : "Create account"} onCancel={close} /></div>
    </Form>
  );
}

function LoginDetails({ login, close }: { login: Login; close: () => void }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(`Email: ${login.email}\nTemporary password: ${login.password}`); toast.success("Copied"); }
    catch { toast.error("Copying is blocked. Select the text and copy it yourself."); }
  };
  return (
    <div className="space-y-4">
      <dl className="space-y-3 rounded-control bg-sunken px-4 py-3"><div><dt className="text-[13px] text-muted">Email</dt><dd className="[overflow-wrap:anywhere]">{login.email}</dd></div><div><dt className="text-[13px] text-muted">Temporary password</dt><dd className="font-mono text-base" data-testid="temporary-password">{login.password}</dd></div></dl>
      <Notice tone="warn">This password is shown only once. Share it privately. They must choose their own at the first sign-in.</Notice>
      <div className="flex justify-end gap-2"><Button onClick={copy}><Copy size={16} />Copy</Button><Button variant="primary" onClick={close}>Done</Button></div>
    </div>
  );
}

export function NewMemberButton() {
  const [open, setOpen] = useState(false);
  const [login, setLogin] = useState<Login | null>(null);
  const close = () => { setOpen(false); setLogin(null); };
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}><Plus size={16} weight="bold" />Add member</Button>
      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())} title={login ? "Account created" : "Add member"}>{login ? <LoginDetails login={login} close={close} /> : <MemberForm close={close} created={setLogin} />}</Dialog>
    </>
  );
}

export function MemberMenu({ member }: { member: Profile }) {
  const { user } = useApp();
  const [editing, setEditing] = useState(false);
  const [login, setLogin] = useState<Login | null>(null);
  const confirmed = useConfirmedAction();
  const name = member.full_name;
  const item = "flex min-h-11 cursor-pointer items-center rounded-control px-3 text-[13px] outline-none data-[highlighted]:bg-sunken sm:min-h-9";
  const reset = () => confirmed({ title: "Reset this password?", body: `The current password stops working. ${name} signs in with a new temporary password and chooses their own.`, confirm: "Reset password" }, () => resetPassword({ id: member.id }), { then: setLogin });
  const toggle = () => confirmed(member.active
    ? { title: "Deactivate this member?", body: `${name} loses access immediately. Their records stay, and open leads, jobs and tasks stay with them until you give those to someone else.`, confirm: "Deactivate" }
    : { tone: "primary", title: "Activate this member?", body: `${name} will be able to sign in again.`, confirm: "Activate" },
  () => setMemberActive({ id: member.id, active: !member.active }), { message: member.active ? "Member deactivated" : "Member activated" });
  const remove = () => confirmed({ title: "Remove this member?", body: `The account of ${name} is deleted for good. If it has sales, jobs or other records, it is deactivated instead so the history stays complete.`, confirm: "Remove member" },
    () => removeMember({ id: member.id }), { message: (d) => (d.outcome === "deleted" ? "Member removed" : "Member has records, so the account was deactivated instead") });
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger aria-label={`Actions for ${name}`} className={buttonClass({ variant: "quiet", size: "icon" })}><DotsThree size={20} weight="bold" /></DropdownMenu.Trigger>
        <DropdownMenu.Portal><DropdownMenu.Content align="end" className="dialog-overlay z-50 w-48 rounded-card border border-line bg-surface p-1.5 shadow-pop">
          <DropdownMenu.Item className={item} onSelect={() => setEditing(true)}>Edit</DropdownMenu.Item>
          {member.id !== user.id && <><DropdownMenu.Item className={item} onSelect={reset}>Reset password</DropdownMenu.Item><DropdownMenu.Item className={item} onSelect={toggle}>{member.active ? "Deactivate" : "Activate"}</DropdownMenu.Item><DropdownMenu.Item className={`${item} text-bad`} onSelect={remove}>Remove</DropdownMenu.Item></>}
        </DropdownMenu.Content></DropdownMenu.Portal>
      </DropdownMenu.Root>
      <Dialog open={editing} onOpenChange={setEditing} title={`Edit ${name}`}><MemberForm member={member} close={() => setEditing(false)} created={() => {}} /></Dialog>
      <Dialog open={!!login} onOpenChange={(o) => !o && setLogin(null)} title="New temporary password">{login && <LoginDetails login={login} close={() => setLogin(null)} />}</Dialog>
    </>
  );
}
