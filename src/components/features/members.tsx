"use client";

import { Copy, DotsThree, Plus } from "@phosphor-icons/react";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { toast } from "sonner";
import { createMember, removeMember, resetPassword, setMemberActive, updateMember } from "@/actions/admin";
import type { Result } from "@/lib/run";
import { ROLE_LABEL, type Profile, type Role } from "@/lib/types";
import { useApp } from "../app-context";
import { Dialog, FormButtons, FormError, Input, Select, useAction, values } from "../form";
import { Button, buttonClass, Notice } from "../ui";

type Login = { email: string; password: string };

function MemberForm({ member, close, created }: { member?: Profile; close: () => void; created: (l: Login) => void }) {
  const { pending, error, fields, submit } = useAction();
  const [role, setRole] = useState<Role>(member?.role ?? "sales");
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
      const v = values(e);
      if (member) submit(() => updateMember({ ...v, id: member.id }), { message: "Member updated", quiet: true, then: close });
      else submit(() => createMember(v), { quiet: true, then: created });
    }}>
      <Input label="Full name" name="full_name" defaultValue={member?.full_name} required maxLength={100} error={fields.full_name} className="sm:col-span-2" autoFocus />
      <Input label="Email" name="email" type="email" defaultValue={member?.email} required error={fields.email} hint="Used to sign in. No email is sent." className="sm:col-span-2" autoComplete="off" />
      <Select label="Role" name="role" value={role} onChange={(e) => setRole(e.target.value as Role)}>{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select>
      {role === "sales" && <Input label="Monthly sales target" name="monthly_target" type="number" inputMode="decimal" min={0} step="any" defaultValue={member?.monthly_target ?? 0} error={fields.monthly_target} />}
      <div className="space-y-3 sm:col-span-2"><FormError>{error}</FormError><FormButtons pending={pending} label={member ? "Save changes" : "Create account"} onCancel={close} /></div>
    </form>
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

type Step = "edit" | "reset" | "toggle" | "remove" | null;
export function MemberMenu({ member }: { member: Profile }) {
  const { user } = useApp();
  const [step, setStep] = useState<Step>(null);
  const [login, setLogin] = useState<Login | null>(null);
  const { pending, error, submit, reset } = useAction();
  const close = () => { setStep(null); setLogin(null); reset(); };
  const me = member.id === user.id;
  const item = "flex min-h-11 cursor-pointer items-center rounded-control px-3 text-[13px] outline-none data-[highlighted]:bg-sunken sm:min-h-9";
  const go = <T,>(action: () => Promise<Result<T>>, then: (d: T) => void) => submit(action, { quiet: true, then });
  const ask = step === "reset" ? { title: "Reset password?", body: `${member.full_name} cannot continue until they sign in with the new temporary password and choose their own.`, label: "Reset password", run: () => go(() => resetPassword({ id: member.id }), setLogin) }
    : step === "toggle" ? { title: member.active ? "Deactivate this member?" : "Activate this member?", body: member.active ? `${member.full_name} loses access immediately. Their records stay.` : `${member.full_name} will be able to sign in again.`, label: member.active ? "Deactivate" : "Activate", run: () => go(() => setMemberActive({ id: member.id, active: !member.active }), () => { toast.success(member.active ? "Member deactivated" : "Member activated"); close(); }) }
      : { title: "Remove this member?", body: `If ${member.full_name} has sales, jobs or other records, the account is deactivated instead so the history stays complete.`, label: "Remove member", run: () => go(() => removeMember({ id: member.id }), (d) => { toast.success(d.outcome === "deleted" ? "Member removed" : "Member has records, so the account was deactivated instead"); close(); }) };
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger aria-label={`Actions for ${member.full_name}`} className={buttonClass({ variant: "quiet", size: "icon" })}><DotsThree size={20} weight="bold" /></DropdownMenu.Trigger>
        <DropdownMenu.Portal><DropdownMenu.Content align="end" className="dialog-overlay z-50 w-48 rounded-card border border-line bg-surface p-1.5 shadow-pop">
          <DropdownMenu.Item className={item} onSelect={() => setStep("edit")}>Edit</DropdownMenu.Item>
          {!me && <><DropdownMenu.Item className={item} onSelect={() => setStep("reset")}>Reset password</DropdownMenu.Item><DropdownMenu.Item className={item} onSelect={() => setStep("toggle")}>{member.active ? "Deactivate" : "Activate"}</DropdownMenu.Item><DropdownMenu.Item className={`${item} text-bad`} onSelect={() => setStep("remove")}>Remove</DropdownMenu.Item></>}
        </DropdownMenu.Content></DropdownMenu.Portal>
      </DropdownMenu.Root>
      <Dialog open={step === "edit"} onOpenChange={(o) => !o && close()} title={`Edit ${member.full_name}`}><MemberForm member={member} close={close} created={() => {}} /></Dialog>
      <Dialog open={!!step && step !== "edit"} onOpenChange={(o) => !o && close()} title={login ? "New temporary password" : ask.title}>
        {login ? <LoginDetails login={login} close={close} /> : (
          <div className="space-y-4"><p className="text-muted">{ask.body}</p><FormError>{error}</FormError><div className="flex justify-end gap-2"><Button variant="quiet" onClick={close}>Cancel</Button><Button variant={step === "remove" || (step === "toggle" && member.active) ? "danger" : "primary"} disabled={pending} onClick={ask.run}>{pending ? "Working..." : ask.label}</Button></div></div>
        )}
      </Dialog>
    </>
  );
}
