"use client";

import { Printer } from "@phosphor-icons/react";
import { useState } from "react";
import { toast } from "sonner";
import { noteDownload } from "@/actions/crm";
import { Button } from "../ui";

/** Opens the browser's print window, where the document can be printed or saved as a PDF. */
export function PrintButton({ record, label = "Print or save as PDF" }: { record?: { kind: "invoice" | "quotation"; id: string }; label?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button variant={record ? "primary" : "secondary"} disabled={busy} onClick={async () => {
      if (record) {
        setBusy(true);
        try { const r = await noteDownload(record); if (!r.ok) { toast.error(r.error); return; } }
        catch { toast.error("We could not reach the server. Please try again."); return; }
        finally { setBusy(false); }
      }
      window.print();
    }}><Printer size={16} />{label}</Button>
  );
}
