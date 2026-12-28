// Stands in for the OpenAI Responses API during local tests, so no key or network is needed.
// It asks for one tool, then answers with what the app sent back.
import { createServer } from "node:http";

const PICK = [[/payment/i, "pending_payments", {}], [/hot lead/i, "hot_leads", {}], [/overdue/i, "follow_ups", { when: "overdue" }], [/report/i, "sales_report", { from: null, to: null }], [/quotation/i, "open_quotations", {}], [/customer (.+)/i, "customer_summary", null]];
let last = null;
createServer(async (req, res) => {
  if (req.method === "GET") { res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify(last)); }
  let raw = ""; for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw); last = { path: req.url, body };
  const question = String(body.input.filter((m) => m.role === "user").at(-1)?.content ?? "");
  if (/fail please/i.test(question)) { res.statusCode = 400; res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ error: { message: "stub failure", type: "invalid_request_error" } })); }
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  let n = 0; const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, sequence_number: n++, ...data })}\n\n`);
  const result = body.input.at(-1), response = { id: "resp_test", object: "response", status: "completed", model: body.model };
  const pick = PICK.find(([re]) => re.test(question));
  if (result.type !== "function_call_output" && pick) {
    const args = pick[2] ?? { search: question.match(pick[0])[1] };
    send("response.completed", { response: { ...response, output: [{ type: "reasoning", id: "rs_test", summary: [], encrypted_content: "test" }, { type: "function_call", id: "fc_test", call_id: "call_test", name: pick[1], arguments: JSON.stringify(args), status: "completed" }] } });
  } else {
    const data = result.type === "function_call_output" ? JSON.parse(result.output) : null;
    const rows = data?.shown ?? data?.matches ?? [];
    const answer = data ? `Found ${data.count ?? rows.length ?? data.sales}.\n${rows.map((r) => `- ${Object.values(r).filter((v) => typeof v !== "object").join(", ")}`).join("\n")}${data.revenue ? `Revenue ${data.revenue}` : ""}` : "I can help with your business records.";
    for (const part of answer.match(/[\s\S]{1,40}/g)) send("response.output_text.delta", { item_id: "msg_test", output_index: 0, content_index: 0, delta: part, logprobs: [] });
    send("response.completed", { response: { ...response, output: [{ type: "message", id: "msg_test", role: "assistant", status: "completed", content: [{ type: "output_text", text: answer, annotations: [] }] }] } });
  }
  res.end();
}).listen(Number(process.env.PORT ?? 3199), "127.0.0.1");
