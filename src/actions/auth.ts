"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { Result } from "@/lib/run";
import { currentProfile } from "@/lib/session";
import { accounts, db, passwordMatches } from "@/lib/supabase";

const credentials = z.object({ email: z.email("Enter a valid email address."), password: z.string().min(1, "Enter your password.").max(200) });

export async function signIn(input: unknown): Promise<Result<null>> {
  const parsed = credentials.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const client = await db();
  const { data, error } = await client.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.status === 429) return { ok: false, error: "Too many attempts. Please wait a few minutes and try again." };
    if (error.code === "user_banned") return { ok: false, error: "This account is not active. Please contact your Admin." };
    if (error.status && error.status < 500) return { ok: false, error: "The email or password is not correct." };
    console.error("Sign-in failed", error.message);
    return { ok: false, error: "Sign-in is not available right now. Please try again shortly." };
  }
  const { data: profile } = await client.from("profiles").select("active").eq("id", data.user.id).maybeSingle();
  if (!profile?.active) {
    await client.auth.signOut();
    return { ok: false, error: "This account is not active. Please contact your Admin." };
  }
  redirect("/dashboard");
}

export async function signOut() {
  await (await db()).auth.signOut({ scope: "local" });
  redirect("/login");
}

const passwords = z.object({
  current: z.string().min(1, "Enter your current password.").max(200),
  next: z.string().min(10, "Use at least 10 characters.").max(72, "Use at most 72 characters.").regex(/[a-zA-Z]/, "Include at least one letter.").regex(/[0-9]/, "Include at least one number."),
  confirm: z.string(),
}).refine((v) => v.next === v.confirm, { path: ["confirm"], message: "The two new passwords do not match." })
  .refine((v) => v.next !== v.current, { path: ["next"], message: "Choose a password you have not just used." });

export async function changePassword(input: unknown): Promise<Result<null>> {
  const user = await currentProfile();
  if (!user || !user.active) return { ok: false, error: "Your session has ended. Please sign in again." };
  const parsed = passwords.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue.message, fields: { [String(issue.path[0])]: issue.message } };
  }
  if (!(await passwordMatches(user.email, parsed.data.current))) {
    return { ok: false, error: "The current password is not correct.", fields: { current: "The current password is not correct." } };
  }
  const admin = accounts();
  const { error } = await admin.auth.admin.updateUserById(user.id, { password: parsed.data.next });
  if (error) {
    if (error.code === "weak_password") return { ok: false, error: "Please choose a stronger password." };
    console.error("Password change failed", error.message);
    return { ok: false, error: "The password could not be changed. Please try again." };
  }
  const { error: flagError } = await admin.rpc("clear_password_flag", { p_user: user.id });
  if (flagError) { console.error("Password flag", flagError.message); return { ok: false, error: "The password was changed, but the account is not unlocked yet. Please contact your Admin." }; }
  // A fresh sign-in replaces this session, and every other device is signed out.
  const client = await db();
  await client.auth.signInWithPassword({ email: user.email, password: parsed.data.next });
  await client.auth.signOut({ scope: "others" });
  redirect("/dashboard");
}
