"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteQuote, setQuoteStatus, type StageMoved } from "@/actions/crm";
import type { Quote } from "@/lib/types";
import { ActionButton, ConfirmButton } from "../form";
import { LinkButton } from "../ui";
import { WonDialog } from "./leads";

export function QuoteActions({ quote, firstOpenLine }: { quote: Pick<Quote, "id" | "status" | "code">; firstOpenLine: string | null }) {
  const router = useRouter();
  const [won, setWon] = useState<StageMoved | null>(null);
  const to = (status: string) => () => setQuoteStatus({ id: quote.id, status });
  return (
    <>
      {quote.status === "Draft" && (
        <>
          <ConfirmButton title="Delete this draft?" body={`${quote.code} will be removed for good.`} confirm="Delete draft" message="Draft deleted" action={() => deleteQuote({ id: quote.id })} then={() => router.push("/quotations")}>Delete</ConfirmButton>
          <LinkButton href={`/quotations/${quote.id}/edit`}>Edit</LinkButton>
          <ActionButton variant="primary" action={to("Sent")} message="Marked as sent">Mark sent</ActionButton>
        </>
      )}
      {quote.status === "Sent" && (
        <>
          <ConfirmButton title="Mark as rejected?" body="Use this when the customer has said no. It cannot be undone, but you can create a new quotation." confirm="Mark rejected" message="Marked as rejected" action={to("Rejected")}>Rejected</ConfirmButton>
          <ActionButton variant="primary" action={to("Accepted")} message="Marked as accepted" then={(r) => { if (r.won) setWon(r); }}>Customer accepted</ActionButton>
        </>
      )}
      <WonDialog won={won} onClose={() => setWon(null)} saleHref={firstOpenLine ? `/sales/new?line=${firstOpenLine}` : null} />
    </>
  );
}
