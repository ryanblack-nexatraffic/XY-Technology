import { NextResponse, type NextRequest } from "next/server";
import { hitHref, type SearchHit } from "@/lib/nav";
import { currentProfile } from "@/lib/session";
import { db } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const user = await currentProfile();
  if (!user || !user.active || user.must_change_password) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return NextResponse.json({ hits: [] });
  const { data, error } = await (await db()).rpc("search_all", { p_query: q, p_limit: 5 });
  if (error) { console.error("Search", error.message); return NextResponse.json({ error: "Search is not available right now." }, { status: 500 }); }
  const hits = (data as SearchHit[]).map((h) => ({ ...h, href: hitHref(h, user.role) })).filter((h) => h.href);
  return NextResponse.json({ hits }, { headers: { "Cache-Control": "no-store" } });
}
