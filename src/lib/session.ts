import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { makeFormat, todayIn } from "./format";
import { db } from "./supabase";
import type { Lookup, Member, Profile, Role, Settings, Stage } from "./types";

/** The signed-in member's own profile, or null. Read from the database on every request. */
export const currentProfile = cache(async (): Promise<Profile | null> => {
  const client = await db();
  const { data } = await client.auth.getClaims();
  if (!data?.claims?.sub) return null;
  const { data: profile, error } = await client.from("profiles").select("*").eq("id", data.claims.sub).maybeSingle();
  if (error) throw new Error(`Could not load your profile: ${error.message}`);
  return profile;
});

/** Everything a page needs about the member and company. Redirects when they may not continue. */
export const session = cache(async () => {
  const client = await db();
  // Loaded together to save a round trip. The database answers only for active members, and nothing is used before the checks below.
  const [user, settings, org, members, stages, lookups] = await Promise.all([
    currentProfile(),
    client.from("org_settings").select("*").single(),
    client.from("organizations").select("name").single(),
    client.rpc("member_directory"),
    client.from("job_stages").select("id,name,kind,position,archived").order("position"),
    client.from("lookups").select("id,kind,name,weight,position,active").order("position"),
  ]);
  if (!user || !user.active) redirect("/login?inactive=1");
  if (user.must_change_password) redirect("/change-password");
  for (const r of [settings, org, members, stages, lookups]) if (r.error) throw new Error(r.error.message);
  const s = settings.data as Settings;
  const directory = members.data as Member[];
  return {
    client, user, settings: s, company: org.data!.name as string, members: directory,
    stages: stages.data as Stage[], lookups: lookups.data as Lookup[],
    format: makeFormat(s), today: todayIn(s.timezone),
    memberName: (id: string | null) => directory.find((m) => m.id === id)?.full_name ?? "Unassigned",
  };
});
export type Session = Awaited<ReturnType<typeof session>>;

/** For pages: the member must have one of these roles and the company must be set up. */
export async function page(...roles: Role[]) {
  const s = await session();
  if (!s.settings.setup_completed_at) redirect("/setup");
  if (roles.length && !roles.includes(s.user.role)) notFound();
  return s;
}

/** Unwraps a query, so a database problem reaches the error page instead of showing an empty list. */
export async function read<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data as T;
}
export async function readPage<T>(query: PromiseLike<{ data: unknown; count: number | null; error: { message: string; code?: string } | null }>) {
  const { data, count, error } = await query;
  // A page number past the end (for example after a delete) is an empty page, not a failure.
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  return { rows: (data ?? []) as T[], total: count ?? 0 };
}
