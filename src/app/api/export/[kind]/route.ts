import { NextResponse, type NextRequest } from "next/server";
import { isDate } from "@/lib/calc";
import { toCsv } from "@/lib/csv";
import { todayIn } from "@/lib/format";
import { currentProfile } from "@/lib/session";
import { db } from "@/lib/supabase";
import type { Expense, Member, Sale } from "@/lib/types";

const BATCH = 1000;

/** Admin-only CSV downloads, built from live records. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const user = await currentProfile();
  if (!user || !user.active || user.must_change_password) return NextResponse.redirect(new URL("/login", request.url));
  const { kind } = await params;
  if (user.role !== "admin" || !["sales", "expenses"].includes(kind)) return new NextResponse("Not found", { status: 404 });
  const client = await db(), isSales = kind === "sales", dateColumn = isSales ? "sold_on" : "spent_on";
  const from = request.nextUrl.searchParams.get("from"), to = request.nextUrl.searchParams.get("to");
  const rows: unknown[] = [];
  for (let at = 0; ; at += BATCH) {
    let q = client.from(isSales ? "sales" : "expenses").select("*").order(dateColumn).order("id").range(at, at + BATCH - 1);
    if (isDate(from)) q = q.gte(dateColumn, from);
    if (isDate(to)) q = q.lte(dateColumn, to);
    const { data, error } = await q;
    if (error) { console.error("Export", error.message); return new NextResponse("The export could not be created. Please try again.", { status: 500 }); }
    rows.push(...data);
    if (data.length < BATCH) break;
  }
  const { data: members } = await client.rpc("member_directory");
  const name = (id: string) => (members as Member[] | null)?.find((m) => m.id === id)?.full_name ?? "";
  const table = isSales
    ? [["Sale ID", "Date", "Sales Member", "Service", "Grand Total", "Payment Status"], ...(rows as Sale[]).map((x) => [x.code, x.sold_on, name(x.owner_id), x.service_name, x.grand_total, x.payment_status])]
    : [["Expense ID", "Date", "Category", "Vendor", "Total", "Status"], ...(rows as Expense[]).map((x) => [x.code, x.spent_on, x.category, x.vendor, x.total, x.status])];
  const { data: settings } = await client.from("org_settings").select("timezone").single();
  return new NextResponse(toCsv(table), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="xy-${kind}-${todayIn(settings?.timezone ?? null)}.csv"`, "Cache-Control": "no-store" } });
}
