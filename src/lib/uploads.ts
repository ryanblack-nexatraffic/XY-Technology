import "server-only";
import { detectType } from "./files";
import { UserError } from "./run";
import type { db } from "./supabase";
import type { Uploaded } from "./types";

/** Reads the start of each uploaded file and confirms it is really a PDF, JPG or PNG. */
export async function verifyUploads(client: Awaited<ReturnType<typeof db>>, userId: string, files: Uploaded[]) {
  await Promise.all(files.map(async (file) => {
    if (file.path.split("/")[1] !== userId) throw new UserError("That file is not yours to attach.");
    const { data, error } = await client.storage.from("documents").createSignedUrl(file.path, 30);
    if (error) throw new UserError(`${file.file_name} did not finish uploading. Please choose it again.`);
    const response = await fetch(data.signedUrl, { headers: { Range: "bytes=0-15" }, cache: "no-store" });
    const type = response.ok ? detectType(new Uint8Array(await response.arrayBuffer())) : null;
    if (!type) {
      await client.storage.from("documents").remove([file.path]);
      throw new UserError(`${file.file_name} is not a valid PDF, JPG or PNG file.`);
    }
  }));
}
