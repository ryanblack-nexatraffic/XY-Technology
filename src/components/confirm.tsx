"use client";

import { Question as QuestionIcon, WarningCircle } from "@phosphor-icons/react";
import { AlertDialog } from "radix-ui";
import { createContext, useCallback, useContext, useRef, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import type { Result } from "@/lib/run";
import { Button, buttonClass, cx } from "./ui";

export type Ask = {
  title: string; body?: ReactNode; confirm: string; tone?: "danger" | "primary";
  /** Figures to check before going ahead. */
  facts?: [string, ReactNode][];
};
/** When `run` is given the popup stays open while it works, and shows the reason if it fails. */
type Request = Ask & { run?: () => Promise<Result<unknown>> };
const Context = createContext<(ask: Request) => Promise<boolean>>(async () => false);

/** Asks the member to confirm. Resolves to true only when they go ahead (and `run`, if any, succeeded). */
export const useConfirm = () => useContext(Context);

/** Runs a server action behind a confirmation, then reports the outcome. */
export function useConfirmedAction() {
  const confirm = useConfirm();
  return async <T,>(ask: Ask, action: () => Promise<Result<T>>, done?: { message?: string | ((data: T) => string); then?: (data: T) => void }) => {
    let data: T | undefined;
    const ok = await confirm({ ...ask, run: async () => { const r = await action(); if (r?.ok) data = r.data; return r; } });
    if (!ok) return false;
    const message = typeof done?.message === "function" ? done.message(data as T) : done?.message;
    if (message) toast.success(message);
    done?.then?.(data as T);
    return true;
  };
}

/** The control to return to afterwards. A menu closes behind the popup, so the button that opened it is used instead. */
function returnPoint() {
  const active = document.activeElement as HTMLElement | null, popup = active?.closest<HTMLElement>("[role=menu], [data-owner]");
  return popup ? document.getElementById(popup.dataset.owner ?? popup.getAttribute("aria-labelledby") ?? "") : active;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<Request | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const answer = useRef<(ok: boolean) => void>(undefined), from = useRef<HTMLElement | null>(null);

  const confirm = useCallback((next: Request) => new Promise<boolean>((resolve) => {
    answer.current?.(false);
    answer.current = resolve; from.current = returnPoint();
    setError(null); setAsk(next);
  }), []);
  const finish = (ok: boolean) => { answer.current?.(ok); answer.current = undefined; setAsk(null); };
  const go = () => {
    if (!ask?.run) return finish(true);
    const run = ask.run;
    setError(null);
    start(async () => {
      try {
        const r = await run();
        if (!r || r.ok) finish(true); else setError(r.error);
      } catch (e) {
        if (e && typeof e === "object" && "digest" in e) { finish(true); throw e; }
        setError("We could not reach the server. Check your connection and try again.");
      }
    });
  };

  const danger = (ask?.tone ?? "danger") === "danger", Icon = danger ? WarningCircle : QuestionIcon;
  return (
    <Context value={confirm}>
      {children}
      <AlertDialog.Root open={!!ask} onOpenChange={(open) => { if (!open && !pending) finish(false); }}>
        <AlertDialog.Portal>
          {/* Above dialogs, because a form inside one can ask too. */}
          <AlertDialog.Overlay className="dialog-overlay fixed inset-0 z-50 bg-[rgb(28_20_29/0.5)]" />
          <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
            <AlertDialog.Content onCloseAutoFocus={(e) => { e.preventDefault(); if (from.current?.isConnected) from.current.focus(); }}
              {...(ask?.body ? {} : { "aria-describedby": undefined })} className="dialog-panel pointer-events-auto max-h-[92dvh] w-full max-w-[420px] overflow-y-auto rounded-card border border-line bg-surface p-5 shadow-pop outline-none">
              <span className={cx("mb-3.5 grid size-10 place-items-center rounded-full", danger ? "bg-bad-soft text-bad" : "bg-brand-soft text-brand-ink")}><Icon size={22} aria-hidden /></span>
              <AlertDialog.Title className="text-lg font-semibold tracking-tight">{ask?.title}</AlertDialog.Title>
              {ask?.body && <AlertDialog.Description asChild><div className="mt-1.5 text-muted">{ask.body}</div></AlertDialog.Description>}
              {ask?.facts && <dl className="mt-4 space-y-1.5 rounded-control bg-sunken px-4 py-3 text-[13px]">{ask.facts.map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-muted">{label}</dt><dd className="text-right font-medium tabular-nums [overflow-wrap:anywhere]">{value}</dd></div>)}</dl>}
              {error && <p role="alert" className="mt-4 rounded-control bg-bad-soft px-4 py-3 text-[13px] text-bad">{error}</p>}
              <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                <AlertDialog.Cancel disabled={pending} className={buttonClass()}>Cancel</AlertDialog.Cancel>
                <Button variant={danger ? "destroy" : "primary"} disabled={pending} onClick={go}>{pending ? "Working..." : ask?.confirm}</Button>
              </div>
            </AlertDialog.Content>
          </div>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </Context>
  );
}
