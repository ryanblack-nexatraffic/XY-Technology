"use client";

import { AlertDialog, Dialog as RadixDialog, Switch as RadixSwitch } from "radix-ui";
import { X } from "@phosphor-icons/react";
import { useId, useState, useTransition, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import type { Result } from "@/lib/run";
import { Button, buttonClass, cx, type ButtonStyle } from "./ui";

/** Runs a server action, tracks progress, and reports the outcome in one consistent way. */
export function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const reset = () => { setError(null); setFields({}); };
  function submit<T>(action: () => Promise<Result<T>>, done?: { message?: string; then?: (data: T) => void; quiet?: boolean }) {
    start(async () => {
      try {
        const r = await action();
        if (!r) return; // the action redirected
        if (r.ok) { reset(); if (done?.message) toast.success(done.message); done?.then?.(r.data); }
        else { setError(r.error); setFields(r.fields ?? {}); if (done?.quiet !== true) toast.error(r.error); }
      } catch (e) {
        if (e && typeof e === "object" && "digest" in e) throw e;
        const message = "We could not reach the server. Check your connection and try again.";
        setError(message); toast.error(message);
      }
    });
  }
  return { pending, error, fields, submit, reset, setError };
}

export function values(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
}

type FieldProps = { label: string; hint?: ReactNode; error?: string; className?: string; optional?: boolean };
function Shell({ label, hint, error, className, optional, id, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={cx("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium">{label}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1.5 text-xs text-bad">{error}</p>}
    </div>
  );
}
const describe = (id: string, hint: unknown, error?: string) => ({ "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined });

export function Input({ label, hint, error, className, optional, ...props }: FieldProps & ComponentProps<"input">) {
  const id = useId();
  return <Shell {...{ label, hint, error, className, optional, id }}><input id={id} className="control" {...describe(id, hint, error)} {...props} /></Shell>;
}
export function Textarea({ label, hint, error, className, optional, ...props }: FieldProps & ComponentProps<"textarea">) {
  const id = useId();
  return <Shell {...{ label, hint, error, className, optional, id }}><textarea id={id} className="control" {...describe(id, hint, error)} {...props} /></Shell>;
}
export function Select({ label, hint, error, className, optional, children, ...props }: FieldProps & ComponentProps<"select">) {
  const id = useId();
  return <Shell {...{ label, hint, error, className, optional, id }}><select id={id} className="control" {...describe(id, hint, error)} {...props}>{children}</select></Shell>;
}
export const FormError = ({ children }: { children: ReactNode }) => (children ? <p role="alert" className="rounded-control bg-bad-soft px-4 py-3 text-[13px] text-bad">{children}</p> : null);

export function Dialog({ open, onOpenChange, title, description, children, wide }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="dialog-overlay fixed inset-0 z-30 bg-[rgb(28_20_29/0.45)]" />
        {/* The scroll area is outside the panel, so long forms work on small phones. */}
        <div className="pointer-events-none fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-6">
          <RadixDialog.Content {...(description ? {} : { "aria-describedby": undefined })} className={cx("dialog-panel pointer-events-auto flex max-h-[92dvh] w-full flex-col rounded-t-card bg-surface shadow-pop outline-none sm:rounded-card", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}>
            <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-5">
              <div><RadixDialog.Title className="text-lg font-semibold tracking-tight">{title}</RadixDialog.Title>
                {description && <RadixDialog.Description className="mt-1 text-[13px] text-muted">{description}</RadixDialog.Description>}</div>
              <RadixDialog.Close aria-label="Close" className={buttonClass({ variant: "quiet", size: "icon" }, "-mr-2 -mt-2")}><X size={18} /></RadixDialog.Close>
            </div>
            <div className="overflow-y-auto px-5 pb-5">{children}</div>
          </RadixDialog.Content>
        </div>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
export function FormButtons({ pending, label, busy = "Saving", onCancel, children }: { pending: boolean; label: string; busy?: string; onCancel?: () => void; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap justify-end gap-2 pt-2">
      {onCancel && <Button variant="quiet" onClick={onCancel}>Cancel</Button>}
      {children}
      <Button type="submit" variant="primary" disabled={pending}>{pending ? `${busy}...` : label}</Button>
    </div>
  );
}

/** A button that opens a dialog. The body receives a function that closes it. */
export function DialogButton({ label, icon, title, description, wide, children, variant, size, ariaLabel }: ButtonStyle & { label: ReactNode; icon?: ReactNode; title: string; description?: ReactNode; wide?: boolean; ariaLabel?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} size={size} aria-label={ariaLabel} onClick={() => setOpen(true)}>{icon}{label}</Button>
      <Dialog open={open} onOpenChange={setOpen} title={title} description={description} wide={wide}>{children(() => setOpen(false))}</Dialog>
    </>
  );
}

export function ActionButton<T>({ action, message, then, children, busy, variant, size, className, ariaLabel }: ButtonStyle & { action: () => Promise<Result<T>>; message?: string; then?: (data: T) => void; children: ReactNode; busy?: string; className?: string; ariaLabel?: string }) {
  const { pending, submit } = useAction();
  return <Button variant={variant} size={size} className={className} aria-label={ariaLabel} disabled={pending} onClick={() => submit(action, { message, then })}>{pending && busy ? busy : children}</Button>;
}

/** For anything that cannot be undone. */
export function ConfirmButton<T>({ action, message, then, title, body, confirm, children, variant = "danger", size, ariaLabel }: ButtonStyle & { action: () => Promise<Result<T>>; message?: string | ((data: T) => string); then?: (data: T) => void; title: string; body: ReactNode; confirm: string; children: ReactNode; ariaLabel?: string }) {
  const [open, setOpen] = useState(false);
  const { pending, submit, error, reset } = useAction();
  return (
    <AlertDialog.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <AlertDialog.Trigger className={buttonClass({ variant, size })} aria-label={ariaLabel}>{children}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="dialog-overlay fixed inset-0 z-30 bg-[rgb(28_20_29/0.45)]" />
        <div className="pointer-events-none fixed inset-0 z-40 flex items-end justify-center p-4 sm:items-center">
          <AlertDialog.Content className="dialog-panel pointer-events-auto w-full max-w-md rounded-card bg-surface p-5 shadow-pop outline-none">
            <AlertDialog.Title className="text-lg font-semibold tracking-tight">{title}</AlertDialog.Title>
            <AlertDialog.Description asChild><div className="mt-2 text-muted">{body}</div></AlertDialog.Description>
            {error && <div className="mt-4"><FormError>{error}</FormError></div>}
            <div className="mt-5 flex justify-end gap-2">
              <AlertDialog.Cancel className={buttonClass({ variant: "quiet" })}>Cancel</AlertDialog.Cancel>
              <Button variant="danger" disabled={pending} onClick={() => submit(action, { quiet: true, then: (d) => { setOpen(false); const m = typeof message === "function" ? message(d) : message; if (m) toast.success(m); then?.(d); } })}>{pending ? "Working..." : confirm}</Button>
            </div>
          </AlertDialog.Content>
        </div>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <RadixSwitch.Root checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={label}
      className="relative h-6 w-10 shrink-0 rounded-full bg-line-strong transition-colors before:absolute before:-inset-2.5 before:content-[''] data-[state=checked]:bg-brand disabled:opacity-60">
      <RadixSwitch.Thumb className="block size-5 translate-x-0.5 rounded-full bg-on-brand shadow-card transition-transform data-[state=checked]:translate-x-[18px]" />
    </RadixSwitch.Root>
  );
}
/** A switch that saves immediately. */
export function SavingSwitch({ checked, label, action }: { checked: boolean; label: string; action: (on: boolean) => Promise<Result> }) {
  const { pending, submit } = useAction();
  const [on, setOn] = useState(checked);
  return <Switch checked={pending ? on : checked} disabled={pending} label={label} onChange={(next) => { setOn(next); submit(() => action(next), { message: `${label}: ${next ? "on" : "off"}` }); }} />;
}
