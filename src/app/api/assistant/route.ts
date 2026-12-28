import { createHash } from "node:crypto";
import OpenAI from "openai";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { assistantTools, instructions, type Refs } from "@/lib/assistant";
import { env } from "@/lib/env";
import { currentProfile, session } from "@/lib/session";

export const maxDuration = 60;
const MAX_ROUNDS = 5;
const body = z.object({ messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(8000) })).min(1).max(20).refine((m) => m.at(-1)!.role === "user" && m.at(-1)!.content.length <= 1000) });
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Streams one answer as JSON lines: {text}, {refs}, {error}, {done}. */
export async function POST(request: NextRequest) {
  // Browsers always say where a request came from. Only this app's own pages may ask.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail("Not allowed.", 403);
  const user = await currentProfile();
  if (!user || !user.active || user.must_change_password) return fail("Please sign in again.", 401);
  if (user.role === "operations") return fail("The assistant is not available for your role.", 403);
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Please ask a question of up to 1,000 characters.", 400);
  if (!env.openaiKey) return fail("The assistant is not connected yet. An Admin needs to add the OpenAI key to the server settings.", 503);
  const s = await session();
  const { data: allowed, error: limitError } = await s.client.rpc("ai_take_turn");
  if (limitError) { console.error("Assistant limit", limitError.message); return fail("The assistant is not available right now.", 500); }
  if (!allowed) return fail("You have asked a lot of questions in a short time. Please wait a minute and try again.", 429);

  const refs: Refs = {}, tools = assistantTools(s, refs);
  const openai = new OpenAI({ apiKey: env.openaiKey, maxRetries: 1, timeout: 45_000 });
  const input: OpenAI.Responses.ResponseInputItem[] = parsed.data.messages.map(({ role, content }) => ({ role, content }));
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (line: object) => controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      try {
        for (let round = 0; ; round++) {
          const events = await openai.responses.create({
            model: env.openaiModel, instructions: instructions(s), input, tools: tools.definitions,
            // The last round must answer with what it has, so a request can never loop.
            tool_choice: round === MAX_ROUNDS - 1 ? "none" : "auto",
            reasoning: { effort: "low" }, max_output_tokens: 4000, stream: true,
            // Nothing is kept by the provider for later retrieval; reasoning travels encrypted between rounds.
            store: false, include: ["reasoning.encrypted_content"],
            safety_identifier: createHash("sha256").update(user.id).digest("hex"),
          }, { signal: request.signal });
          let finished: OpenAI.Responses.Response | null = null;
          for await (const event of events) {
            if (event.type === "response.output_text.delta" || event.type === "response.refusal.delta") send({ text: event.delta });
            else if (event.type === "response.completed" || event.type === "response.incomplete") finished = event.response;
            else if (event.type === "response.failed") throw new Error(event.response.error?.message ?? "Response failed");
            else if (event.type === "error") throw new Error(event.message);
          }
          if (!finished) throw new Error("The stream ended early");
          if (finished.status === "incomplete") { send({ error: "The answer was cut short. Try a narrower question." }); break; }
          const calls = finished.output.filter((item) => item.type === "function_call");
          if (!calls.length) { send({ refs }); break; }
          input.push(...(finished.output as OpenAI.Responses.ResponseInputItem[]));
          const results = await Promise.all(calls.map((c) => tools.call(c.name, c.arguments)));
          calls.forEach((c, i) => input.push({ type: "function_call_output", call_id: c.call_id, output: results[i] }));
        }
        send({ done: true });
      } catch (error) {
        if (!request.signal.aborted) {
          console.error("Assistant", error instanceof OpenAI.APIError ? `${error.status} ${error.code ?? ""} ${error.message}` : error);
          send({ error: "The assistant could not answer just now. Please try again." });
        }
      } finally {
        try { controller.close(); } catch {}
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}
