import { NextResponse, type NextRequest } from "next/server";
import { isUuid } from "@/lib/query";
import { currentProfile } from "@/lib/session";
import { db } from "@/lib/supabase";

/** Opens a private file. The database decides who may; every opening is written to the audit log. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentProfile();
  if (!user || !user.active || user.must_change_password) return NextResponse.redirect(new URL("/login", request.url));
  const { id } = await params;
  const missing = () => new NextResponse("This file does not exist, or you do not have access to it.", { status: 404 });
  if (!isUuid(id)) return missing();
  const client = await db();
  const { data: file } = await client.from("documents").select("path,file_name").eq("id", id).maybeSingle();
  if (!file) return missing();
  const { error: logError } = await client.rpc("log_download", { p_kind: "document", p_id: id });
  if (logError) return missing();
  const view = request.nextUrl.searchParams.get("view") === "1";
  const { data, error } = await client.storage.from("documents").createSignedUrl(file.path, 60, view ? undefined : { download: file.file_name });
  if (error) { console.error("Document", error.message); return new NextResponse("The file could not be opened. Please try again.", { status: 502 }); }
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
