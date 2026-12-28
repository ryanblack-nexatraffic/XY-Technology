"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteQuote, setQuoteStatus, type StageMoved } from "@/actions/crm";
import type { Quote } from "@/lib/types";
import { ActionButton } from "../form";
import { LinkButton } from "../ui";
import { WonDialog } from "./leads";

export function QuoteActions({ quote, firstOpenLine }: { quote: Pick<Quote, "id" | "status" | "code" | "expired">; firstOpenLine: string | null }) {
  const router = useRouter();
  const [won, setWon] = useState<StageMoved | null>(null);
  const to = (status: string) => () => setQuoteStatus({ id: quote.id, status });
  return (
    <>
      {quote.status === "Draft" && (
        <>
          <ActionButton variant="danger" ask={{ title: "Delete this draft?", body: `${quote.code} will be removed for good.`, confirm: "Delete draft" }} message="Draft deleted" action={() => deleteQuote({ id: quote.id })} then={() => router.push("/quotations")}>Delete</ActionButton>
          <LinkButton href={`/quotations/${quote.id}/edit`}>Edit</LinkButton>
          <ActionButton variant="primary" ask={{ tone: "primary", title: "Mark this quotation as sent?", body: `${quote.code} can no longer be edited or deleted after this. The app does not send it for you.`, confirm: "Mark sent" }} action={to("Sent")} message="Marked as sent">Mark sent</ActionButton>
        </>
      )}
      {quote.status === "Sent" && (
        <>
          <ActionButton variant="danger" ask={{ title: "Mark as rejected?", body: "Use this when the customer has said no. It cannot be undone, but you can create a new quotation.", confirm: "Mark rejected" }} message="Marked as rejected" action={to("Rejected")}>Rejected</ActionButton>
          <ActionButton variant="primary" ask={{ tone: "primary", title: "Has the customer accepted?", body: `${quote.expired ? "This quotation is past its valid until date, so check that the price still stands. " : ""}${quote.code} is locked as accepted, the deal is marked as won and the sale can be created. This cannot be undone.`, confirm: "Mark accepted" }} action={to("Accepted")} message="Marked as accepted" then={(r) => { if (r.won) setWon(r); }}>Customer accepted</ActionButton>
        </>
      )}
      <WonDialog won={won} onClose={() => setWon(null)} saleHref={firstOpenLine ? `/sales/new?line=${firstOpenLine}` : null} />
    </>
  );
}
