import "server-only";
import { refresh } from "next/cache";
import { z } from "zod";
import { currentProfile } from "./session";
import { db } from "./supabase";
import type { Profile, Role } from "./types";

export type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string; fields?: Record<string, string> };

/** An error whose message is written for the person using the app. */
export class UserError extends Error {}

type Client = Awaited<ReturnType<typeof db>>;
type Context = { client: Client; user: Profile; rpc: <R = unknown>(name: string, args?: object) => Promise<R> };

/** Turns database errors into something safe to show. Unexpected ones are logged and kept private. */
export function explain(error: { message: string; code?: string }): string {
  if (error.code === "P0001" || error.code === "42501") return error.message.startsWith("permission denied") ? "You do not have permission to do this." : error.message;
  if (error.code === "23514" || error.code === "22P02" || error.code === "22003" || error.code === "23502") return "One of the values is not valid. Please check the form.";
  console.error("Database error", error.code, error.message);
  return "Something went wrong on our side. Please try again.";
}

/** Every write goes through here: signed-in check, role check, input validation, then the database's own checks. */
export async function run<S extends z.ZodType, T>(roles: Role[], schema: S, input: unknown, fn: (data: z.output<S>, ctx: Context) => Promise<T>): Promise<Result<T>> {
  try {
    const user = await currentProfile();
    if (!user || !user.active || user.must_change_password) return { ok: false, error: "Your session has ended. Please sign in again." };
    if (!roles.includes(user.role)) return { ok: false, error: "You do not have permission to do this." };
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const issue of parsed.error.issues) fields[issue.path.join(".")] ??= issue.message;
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form.", fields };
    }
    const client = await db();
    const rpc = async <R,>(name: string, args?: object) => {
      const { data, error } = await client.rpc(name, args);
      if (error) throw new UserError(explain(error));
      return data as R;
    };
    const data = await fn(parsed.data, { client, user, rpc });
    refresh();
    return { ok: true, data };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Action failed", error);
    return { ok: false, error: "Something went wrong on our side. Please try again." };
  }
}

export const ALL: Role[] = ["admin", "sales", "operations"];
export const OFFICE: Role[] = ["admin", "sales"];

export const id = z.uuid("Choose an item from the list.");
export const optionalId = z.union([z.literal(""), z.uuid()]).optional().transform((v) => v || null);
export const text = (label: string, max: number) => z.string().trim().min(1, `${label} is required.`).max(max, `${label} is too long.`);
export const optionalText = (max: number) => z.string().trim().max(max, "This is too long.").optional().default("");
export const amount = (label: string) => z.coerce.number(`${label} must be a number.`).min(0, `${label} cannot be negative.`).max(999_999_999_999, `${label} is too large.`);
export const rate = z.coerce.number("Tax rate must be a number.").min(0, "Tax rate must be between 0 and 100.").max(100, "Tax rate must be between 0 and 100.");
export const email = z.union([z.literal(""), z.email("Enter a valid email address.")]).optional().default("");
export const phone = z.string().trim().max(30, "Phone number is too long.").regex(/^[0-9+()\-.\s]*$/, "Use only digits, spaces and + - ( ).").optional().default("");
export const checkbox = z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean());
export const uploaded = z.object({ path: z.string().min(10).max(300), file_name: z.string().min(1).max(200) });
export const day = z.iso.date("Choose a valid date.");
