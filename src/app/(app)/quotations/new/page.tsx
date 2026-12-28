import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ServiceOption } from "@/components/features/leads";
import { QuoteForm } from "@/components/features/quote-form";
import { PageHeader } from "@/components/ui";
import { isUuid, params, type Search } from "@/lib/query";
import { page, read } from "@/lib/session";
import type { Lead } from "@/lib/types";

export const metadata: Metadata = { title: "New quotation" };

export default async function NewQuotePage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin", "sales");
  const leadId = (await params(searchParams)).get("lead");
  const [services, lead] = await Promise.all([
    read<ServiceOption[]>(s.client.from("services").select("id,code,name,price,tax_rate,active").order("name")),
    leadId && isUuid(leadId) ? read<Lead | null>(s.client.from("lead_list").select("*").eq("id", leadId).maybeSingle()) : null,
  ]);
  if (leadId && !lead) notFound();
  return (<><PageHeader back={lead ? { href: `/leads/${lead.id}`, label: "lead" } : { href: "/quotations", label: "quotations" }} title="New quotation" description={lead ? `For ${lead.name}, ${lead.code}` : undefined} /><QuoteForm services={services} lead={lead ?? undefined} /></>);
}
