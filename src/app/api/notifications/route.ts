import { NextResponse } from "next/server";
import { notifications } from "@/lib/notifications";
import { currentProfile } from "@/lib/session";

export async function GET() {
  const user = await currentProfile();
  if (!user || !user.active || user.must_change_password) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  try { return NextResponse.json(await notifications(), { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { console.error("Notifications", e); return NextResponse.json({ error: "Could not load notifications." }, { status: 500 }); }
}
