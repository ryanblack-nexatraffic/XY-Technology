"use client";

import { DownloadSimple, FilePdf, FileImage } from "@phosphor-icons/react";
import { fileSize } from "@/lib/format";
import type { Doc } from "@/lib/types";
import { useApp } from "../app-context";
import { buttonClass } from "../ui";

export function DocumentList({ documents, empty }: { documents: Doc[]; empty: string }) {
  const { format } = useApp();
  if (!documents.length) return <p className="text-muted">{empty}</p>;
  return (
    <ul className="space-y-3">
      {documents.map((d) => {
        const I = d.mime === "application/pdf" ? FilePdf : FileImage;
        return (
          <li key={d.id} className="flex items-center gap-3">
            <I size={22} className="shrink-0 text-muted" aria-hidden />
            <span className="min-w-0 flex-1"><a href={`/api/documents/${d.id}?view=1`} target="_blank" rel="noopener" className="block truncate font-medium underline-offset-4 hover:underline">{d.label || d.file_name}</a>
              <span className="block truncate text-xs text-muted">{d.origin === "correction" ? "Replacement, " : ""}{d.uploaded_name}, {format.date(d.created_at)}, {fileSize(d.size_bytes)}</span></span>
            <a href={`/api/documents/${d.id}`} aria-label={`Download ${d.file_name}`} className={buttonClass({ variant: "quiet", size: "icon" })}><DownloadSimple size={17} /></a>
          </li>
        );
      })}
    </ul>
  );
}
