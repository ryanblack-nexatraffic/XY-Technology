"use server";

import { z } from "zod";
import { FILE_TYPES, MAX_FILE_BYTES } from "@/lib/files";
import { ALL, run, UserError } from "@/lib/run";
import { env } from "@/lib/env";

/** Gives the browser a one-time address to upload one file straight to private storage. */
export async function prepareUpload(input: unknown) {
  return run(ALL, z.object({
    type: z.string().refine((t) => t in FILE_TYPES, "Choose a PDF, JPG or PNG file."),
    size: z.number().int().min(1, "This file is empty.").max(MAX_FILE_BYTES, "Files can be up to 10 MB."),
  }), input, async (d, { client, user }) => {
    const path = `${user.org_id}/${user.id}/${crypto.randomUUID()}.${FILE_TYPES[d.type]}`;
    const { data, error } = await client.storage.from("documents").createSignedUploadUrl(path);
    if (error) { console.error("Upload", error.message); throw new UserError("The upload could not start. Please try again."); }
    return { path, url: new URL(data.signedUrl, env.supabaseUrl).toString() };
  });
}

/** Removes a file that was uploaded but not attached to anything. Attached files are refused by the database. */
export async function discardUpload(input: unknown) {
  return run(ALL, z.object({ path: z.string().max(300) }), input, async (d, { client, user }) => {
    if (d.path.split("/")[1] === user.id) await client.storage.from("documents").remove([d.path]);
    return null;
  });
}
