"use client";

import { FileArrowUp, Trash } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { discardUpload, prepareUpload } from "@/actions/files";
import { ACCEPT, FILE_TYPES, MAX_FILE_BYTES } from "@/lib/files";
import type { Uploaded } from "@/lib/types";
import StatusMark from "./bits/StatusMark";
import { buttonClass } from "./ui";

type State = { status: "idle" } | { status: "running"; name: string; progress: number } | { status: "done"; name: string; path: string } | { status: "failed"; name: string; error: string };

function send(url: string, file: File, onProgress: (n: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("content-type", file.type);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    x.onload = () => (x.status < 300 ? resolve() : reject(new Error()));
    x.onerror = () => reject(new Error());
    x.send(file);
  });
}

/** Uploads straight to private storage as soon as a file is chosen, then reports its address. */
export function FilePicker({ label, required, onChange }: { label: string; required?: boolean; onChange: (file: Uploaded | null) => void }) {
  const [state, setState] = useState<State>({ status: "idle" });
  const input = useRef<HTMLInputElement>(null);

  async function choose(file: File | undefined) {
    if (input.current) input.current.value = "";
    if (!file) return;
    if (state.status === "done") void discardUpload({ path: state.path });
    onChange(null);
    const fail = (error: string) => setState({ status: "failed", name: file.name, error });
    if (!(file.type in FILE_TYPES)) return fail("Choose a PDF, JPG or PNG file.");
    if (file.size > MAX_FILE_BYTES) return fail("This file is larger than 10 MB.");
    setState({ status: "running", name: file.name, progress: 0 });
    try {
      const ready = await prepareUpload({ type: file.type, size: file.size });
      if (!ready.ok) return fail(ready.error);
      await send(ready.data.url, file, (progress) => setState({ status: "running", name: file.name, progress }));
      setState({ status: "done", name: file.name, path: ready.data.path });
      onChange({ path: ready.data.path, file_name: file.name.slice(0, 200) });
    } catch { fail("The upload stopped. Please try again."); }
  }
  function remove() {
    if (state.status === "done") void discardUpload({ path: state.path });
    setState({ status: "idle" }); onChange(null);
  }

  const mark = state.status === "idle" ? "pending" : state.status;
  return (
    <div className="flex items-center gap-3 rounded-control border border-line px-3 py-2.5">
      <StatusMark status={mark} progress={state.status === "running" ? state.progress : undefined} size={20} color="var(--brand-ink)" doneColor="var(--good)" errorColor="var(--bad)" />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium">{label}{!required && <span className="font-normal text-muted"> (optional)</span>}</p>
        <p className={state.status === "failed" ? "text-xs text-bad" : "truncate text-xs text-muted"} aria-live="polite">
          {state.status === "idle" ? "PDF, JPG or PNG, up to 10 MB" : state.status === "failed" ? state.error : state.name}
        </p>
      </div>
      {state.status === "done" && <button type="button" onClick={remove} aria-label={`Remove ${label}`} className={buttonClass({ variant: "quiet", size: "icon" })}><Trash size={16} /></button>}
      <label className={buttonClass({ size: "sm" }, "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-ink")}>
        <FileArrowUp size={16} aria-hidden />{state.status === "idle" ? "Choose" : "Replace"}
        <input ref={input} type="file" accept={ACCEPT} className="sr-only" aria-label={`Choose file for ${label}`} disabled={state.status === "running"} onChange={(e) => choose(e.target.files?.[0])} />
      </label>
    </div>
  );
}
