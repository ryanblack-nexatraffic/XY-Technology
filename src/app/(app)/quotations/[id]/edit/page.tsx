import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ServiceOption } from "@/components/features/leads";
import { QuoteForm } from "@/components/features/quote-form";
import { PageHeader } from "@/components/ui";
import { loadQuote } from "@/lib/quotes";
import { page, read } from "@/lib/session";

export const metadata: Metadata = { title: "Edit quotation" };

export default async function EditQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const s = await page("admin", "sales");
  const { quote, lines } = await loadQuote(s, (await params).id);
  if (quote.status !== "Draft") redirect(`/quotations/${quote.id}`);
  const services = await read<ServiceOption[]>(s.client.from("services").select("id,code,name,price,tax_rate,active").order("name"));
  const days = Math.round((Date.parse(quote.valid_until) - Date.parse(quote.issued_on)) / 86400000);
  return (<><PageHeader back={{ href: `/quotations/${quote.id}`, label: quote.code }} title={`Edit ${quote.code}`} description="Validity is counted from the day you save." /><QuoteForm services={services} quote={quote} lines={lines} validDays={Math.max(1, days)} /></>);
}
