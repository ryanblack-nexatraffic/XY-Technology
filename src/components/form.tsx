"use client";

import { Checkbox as RadixCheckbox, Dialog as RadixDialog, Switch as RadixSwitch } from "radix-ui";
import { Check, Eye, EyeSlash, X } from "@phosphor-icons/react";
import { useCallback, useContext, useId, useMemo, useRef, useState, useTransition, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import type { Result } from "@/lib/run";
import { useConfirm, useConfirmedAction, type Ask } from "./confirm";
import { FormErrors } from "./form-context";
import { DatePicker, Picker, type DatePickerProps, type PickerProps } from "./pickers";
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

/** What is wrong with a field, in our own words instead of the browser's popup. */
function problem(el: HTMLInputElement | HTMLTextAreaElement): string | null {
  if (el.dataset.for) return el.dataset.required && !el.value ? el.dataset.message ?? "This field is required." : null;
  const v = el.validity;
  if (!el.willValidate || v.valid) return null;
  if (v.valueMissing) return "This field is required.";
  if (v.badInput) return "Enter a number.";
  if (v.typeMismatch) return el.type === "email" ? "Enter a valid email address." : "Enter a full web address, starting with https://";
  const { min, max, step } = el as HTMLInputElement;
  if (v.rangeUnderflow) return `Enter ${min} or more.`;
  if (v.rangeOverflow) return `Enter ${max} or less.`;
  if (v.stepMismatch) return step === "1" ? "Enter a whole number." : "Enter a valid number.";
  if (v.tooShort) return `Use at least ${el.minLength} characters.`;
  if (v.tooLong) return `Use at most ${el.maxLength} characters.`;
  return "Please check this field.";
}

/** Checks every field first, shows each message under its field, and moves to the first one. */
export function Form({ onSubmit, children, ...props }: Omit<ComponentProps<"form">, "onSubmit"> & { onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const clear = useCallback((id: string) => setErrors((all) => { if (!(id in all)) return all; const next = { ...all }; delete next[id]; return next; }), []);
  const shared = useMemo(() => ({ errors, clear }), [errors, clear]);
  return (
    <FormErrors value={shared}>
      <form noValidate {...props} onInput={(e) => clear((e.target as HTMLElement).id)} onSubmit={(e) => {
        e.preventDefault();
        const found: Record<string, string> = {};
        for (const el of e.currentTarget.elements) {
          if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) continue;
          const message = problem(el), id = el.dataset.for ?? el.id;
          if (message && id) found[id] ??= message;
        }
        setErrors(found);
        const first = Object.keys(found)[0];
        if (first) document.getElementById(first)?.focus(); else onSubmit(e);
      }}>{children}</form>
    </FormErrors>
  );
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

/** Our own check is the latest word on a field; otherwise the server's message is shown. */
const useProblem = (id: string, error?: string) => { const { errors } = useContext(FormErrors); return errors[id] ?? error; };

export function Input({ label, hint, error: given, className, optional, ...props }: FieldProps & ComponentProps<"input">) {
  const id = useId(), error = useProblem(id, given);
  // Scrolling the page must never change a number that happens to have the cursor in it.
  return <Shell {...{ label, hint, error, className, optional, id }}><input id={id} className="control" autoComplete="off" onWheel={props.type === "number" ? (e) => e.currentTarget.blur() : undefined} {...describe(id, hint, error)} {...props} /></Shell>;
}
export function PasswordInput({ label, hint, error: given, className, optional, ...props }: FieldProps & Omit<ComponentProps<"input">, "type">) {
  const id = useId(), error = useProblem(id, given);
  const [show, setShow] = useState(false);
  return (
    <Shell {...{ label, hint, error, className, optional, id }}>
      <div className="relative">
        <input id={id} type={show ? "text" : "password"} className="control !pr-12" {...describe(id, hint, error)} {...props} />
        <button type="button" onClick={() => setShow(!show)} aria-label={`${show ? "Hide" : "Show"} ${label.toLowerCase()}`} className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-control text-muted hover:text-ink">{show ? <EyeSlash size={18} /> : <Eye size={18} />}</button>
      </div>
    </Shell>
  );
}
export function Textarea({ label, hint, error: given, className, optional, ...props }: FieldProps & ComponentProps<"textarea">) {
  const id = useId(), error = useProblem(id, given);
  return <Shell {...{ label, hint, error, className, optional, id }}><textarea id={id} className="control" {...describe(id, hint, error)} {...props} /></Shell>;
}
export function Select({ label, hint, error: given, className, optional, ...props }: FieldProps & Omit<PickerProps, "id" | "className">) {
  const id = useId(), error = useProblem(id, given);
  return <Shell {...{ label, hint, error, className, optional, id }}><Picker id={id} {...describe(id, hint, error)} {...props} /></Shell>;
}
export function DateField({ label, hint, error: given, className, optional, ...props }: FieldProps & Omit<DatePickerProps, "id" | "className">) {
  const id = useId(), error = useProblem(id, given);
  return <Shell {...{ label, hint, error, className, optional, id }}><DatePicker id={id} {...describe(id, hint, error)} {...props} /></Shell>;
}
export function Checkbox({ label, name, defaultChecked, className }: { label: string; name: string; defaultChecked?: boolean; className?: string }) {
  const id = useId();
  return (
    <div className={cx("flex min-h-11 items-center gap-2.5", className)}>
      <RadixCheckbox.Root id={id} name={name} defaultChecked={defaultChecked} className="relative grid size-5 shrink-0 place-items-center rounded-[6px] border border-line-strong bg-surface text-on-brand transition-colors before:absolute before:-inset-3 before:content-[''] data-[state=checked]:border-brand data-[state=checked]:bg-brand">
        <RadixCheckbox.Indicator><Check size={13} weight="bold" /></RadixCheckbox.Indicator>
      </RadixCheckbox.Root>
      <label htmlFor={id} className="cursor-pointer select-none">{label}</label>
    </div>
  );
}
export const FormError = ({ children }: { children: ReactNode }) => (children ? <p role="alert" className="rounded-control bg-bad-soft px-4 py-3 text-[13px] text-bad">{children}</p> : null);

export function Dialog({ open, onOpenChange, title, description, children, wide }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: ReactNode; children: ReactNode; wide?: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="dialog-overlay fixed inset-0 z-30 bg-[rgb(28_20_29/0.45)]" />
        {/* The scroll area is outside the panel, so long forms work on small phones. */}
        <div className="pointer-events-none fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-6">
          <RadixDialog.Content ref={panel}
            // A stray click beside a form must not throw away what was typed. Close, Cancel and Escape still work.
            onInteractOutside={(e) => { if (panel.current?.querySelector("form")) e.preventDefault(); }}
            {...(description ? {} : { "aria-describedby": undefined })} className={cx("dialog-panel pointer-events-auto flex max-h-[92dvh] w-full flex-col rounded-t-card bg-surface shadow-pop outline-none sm:rounded-card", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}>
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

/** Runs an action straight away, or after a confirmation when `ask` is given. */
export function ActionButton<T>({ action, message, then, ask, children, busy, variant, size, className, ariaLabel, disabled }: ButtonStyle & { action: () => Promise<Result<T>>; message?: string | ((data: T) => string); then?: (data: T) => void; ask?: Ask; children: ReactNode; busy?: string; className?: string; ariaLabel?: string; disabled?: boolean }) {
  const { pending, submit } = useAction();
  const confirmed = useConfirmedAction();
  const run = () => ask ? void confirmed(ask, action, { message, then }) : submit(action, { then: (d) => { const m = typeof message === "function" ? message(d) : message; if (m) toast.success(m); then?.(d); } });
  return <Button variant={variant} size={size} className={className} aria-label={ariaLabel} disabled={disabled || pending} onClick={run}>{pending && busy ? busy : children}</Button>;
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <RadixSwitch.Root checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={label}
      className="relative h-6 w-10 shrink-0 rounded-full bg-line-strong transition-colors before:absolute before:-inset-2.5 before:content-[''] data-[state=checked]:bg-brand disabled:opacity-60">
      <RadixSwitch.Thumb className="block size-5 translate-x-0.5 rounded-full bg-on-brand shadow-card transition-transform data-[state=checked]:translate-x-[18px]" />
    </RadixSwitch.Root>
  );
}
/** A switch that saves immediately. `askOff` asks first when turning something off has consequences. */
export function SavingSwitch({ checked, label, action, askOff }: { checked: boolean; label: string; action: (on: boolean) => Promise<Result>; askOff?: Ask }) {
  const { pending, submit } = useAction();
  const confirm = useConfirm();
  const [on, setOn] = useState(checked);
  return <Switch checked={pending ? on : checked} disabled={pending} label={label} onChange={async (next) => {
    if (!next && askOff && !(await confirm(askOff))) return;
    setOn(next); submit(() => action(next), { message: `${label}: ${next ? "on" : "off"}` });
  }} />;
}
