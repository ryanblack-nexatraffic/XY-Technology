import type { Metadata } from "next";
import { Assistant } from "@/components/features/assistant";
import { Notice, PageHeader } from "@/components/ui";
import { env } from "@/lib/env";
import { page } from "@/lib/session";

export const metadata: Metadata = { title: "AI Assistant" };

export default async function AssistantPage() {
  const s = await page("admin", "sales");
  return (
    <>
      <PageHeader title="AI Assistant" description="Ask about payments, leads, follow-ups, quotations, sales and customers." />
      {!env.openaiKey && <Notice tone="warn" className="mb-5 max-w-3xl">{s.user.role === "admin" ? "The assistant is not connected yet. Add OPENAI_API_KEY to the server settings, then redeploy." : "The assistant is not connected yet. Please ask your Admin."}</Notice>}
      <Assistant examples={["Show pending payments", "Show hot leads", "Show overdue follow-ups", "Sales report for this month", "Which quotations are waiting for an answer?"]} />
    </>
  );
}
