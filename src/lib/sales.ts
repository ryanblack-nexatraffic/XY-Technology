import "server-only";
import { notFound } from "next/navigation";
import { isUuid } from "./query";
import { read, type Session } from "./session";
import type { Sale } from "./types";

export async function loadSale(s: Session, id: string) {
  if (!isUuid(id)) notFound();
  const sale = await read<Sale | null>(s.client.from("sale_list").select("*").eq("id", id).maybeSingle());
  if (!sale) notFound();
  return sale;
}
