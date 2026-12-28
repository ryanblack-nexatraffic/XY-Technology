import "server-only";
import { notFound } from "next/navigation";
import { isUuid } from "./query";
import { read, type Session } from "./session";
import type { Quote, QuoteLine } from "./types";

export async function loadQuote(s: Session, id: string) {
  if (!isUuid(id)) notFound();
  const quote = await read<Quote | null>(s.client.from("quote_list").select("*").eq("id", id).maybeSingle());
  if (!quote) notFound();
  const lines = await read<QuoteLine[]>(s.client.from("quote_lines").select("*").eq("quote_id", id).order("position"));
  return { quote, lines };
}
