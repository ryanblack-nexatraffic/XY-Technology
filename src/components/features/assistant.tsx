"use client";

import { ArrowUp, Stop } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, cx, Notice } from "../ui";

type Message = { role: "user" | "assistant"; content: string; refs?: Record<string, string>; error?: string };
const HISTORY = 12;

/** Shows the answer as text, with record codes from our own lookups turned into links. */
function Answer({ text, refs }: { text: string; refs?: Record<string, string> }) {
  const codes = Object.keys(refs ?? {}).sort((a, b) => b.length - a.length);
  const split = codes.length ? new RegExp(`(${codes.map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![0-9])`) : null;
  const inline = (line: string) => (split ? line.split(split).map((part, i) => (refs![part] ? <Link key={i} href={refs![part]} className="font-medium text-brand-ink underline-offset-4 hover:underline">{part}</Link> : part)) : line);
  return (
    <div className="space-y-1.5 [overflow-wrap:anywhere]">
      {text.split("\n").filter((l) => l.trim()).map((l, i) => (/^\s*[-•]\s+/.test(l) ? <p key={i} className="flex gap-2.5"><span aria-hidden className="mt-[9px] size-1 shrink-0 rounded-full bg-muted" /><span className="min-w-0">{inline(l.replace(/^\s*[-•]\s+/, ""))}</span></p> : <p key={i}>{inline(l)}</p>))}
    </div>
  );
}

export function Assistant({ examples }: { examples: string[] }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null), end = useRef<HTMLDivElement>(null), input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => { if (messages.length) end.current?.scrollIntoView({ block: "nearest" }); }, [messages]);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const history = [...messages.filter((m) => m.content), { role: "user" as const, content: q }];
    const change = (fn: (m: Message) => Message) => setMessages((all) => all.map((m, i) => (i === all.length - 1 ? fn(m) : m)));
    setMessages((all) => [...all, { role: "user", content: q }, { role: "assistant", content: "" }]);
    setText(""); setBusy(true);
    const controller = new AbortController(); abort.current = controller;
    try {
      const res = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history.slice(-HISTORY).map(({ role, content }) => ({ role, content: content.slice(0, 8000) })) }), signal: controller.signal });
      if (!res.ok || !res.body) { const body = await res.json().catch(() => null); throw new Error(body?.error ?? "The assistant is not available right now."); }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let rest = "", ended = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (rest + value).split("\n"); rest = lines.pop()!;
        for (const line of lines) {
          const e = JSON.parse(line) as { text?: string; refs?: Record<string, string>; error?: string; done?: boolean };
          if (e.text) change((m) => ({ ...m, content: m.content + e.text }));
          if (e.refs) change((m) => ({ ...m, refs: e.refs }));
          if (e.error) { ended = true; change((m) => ({ ...m, error: e.error })); }
          if (e.done) ended = true;
        }
      }
      if (!ended) throw new Error("The connection was lost before the answer was complete.");
    } catch (error) {
      const stopped = controller.signal.aborted;
      change((m) => ({ ...m, error: stopped ? "Stopped." : error instanceof TypeError ? "We could not reach the server. Check your connection and try again." : (error as Error).message }));
    } finally { setBusy(false); input.current?.focus(); }
  }

  return (
    <div className={cx("flex max-w-3xl flex-col", messages.length > 0 && "min-h-[calc(100dvh-220px)]")}>
      <div className="flex-1">
        {!messages.length ? (
          <div className="py-4"><p className="mb-3 text-muted">Try one of these, or ask in your own words.</p><ul className="flex flex-wrap gap-2">{examples.map((e) => <li key={e}><Button onClick={() => ask(e)}>{e}</Button></li>)}</ul></div>
        ) : (
          <ol className="space-y-6 pb-6" aria-live="polite" aria-busy={busy}>
            {messages.map((m, i) => (
              <li key={i} className={cx(m.role === "user" && "flex justify-end")}>
                <span className="sr-only">{m.role === "user" ? "You" : "Assistant"}</span>
                {m.role === "user" ? <p className="max-w-[85%] whitespace-pre-wrap rounded-card bg-brand-soft px-4 py-2.5 [overflow-wrap:anywhere]">{m.content}</p> : (
                  <div className="space-y-3">
                    {m.content ? <Answer text={m.content} refs={m.refs} /> : busy && i === messages.length - 1 && <p className="animate-pulse text-muted motion-reduce:animate-none">Looking through your records...</p>}
                    {m.error && <Notice tone={m.error === "Stopped." ? "neutral" : "bad"}>{m.error}</Notice>}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
        <div ref={end} className="scroll-mb-40" />
      </div>
      <form className="sticky bottom-0 bg-bg pb-4 pt-2" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <label htmlFor="question" className="mb-1.5 block text-[13px] font-medium">Your question</label>
        <div className="flex items-end gap-2">
          <textarea id="question" ref={input} rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} className="control flex-1 resize-none" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(text); } }} />
          {busy ? <Button size="icon" aria-label="Stop" onClick={() => abort.current?.abort()}><Stop size={18} weight="fill" /></Button> : <Button type="submit" variant="primary" size="icon" aria-label="Ask" disabled={!text.trim()}><ArrowUp size={18} weight="bold" /></Button>}
        </div>
        <p className="mt-2 text-xs text-muted">Answers use only records you can open. Check important figures before acting on them. Questions and the matching records are sent to OpenAI.</p>
      </form>
    </div>
  );
}
