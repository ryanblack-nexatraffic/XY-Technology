import type { Metadata } from "next";
import { ToggleSwitch } from "@/components/features/toggles";
import { Card, PageHeader } from "@/components/ui";
import { AUTOMATIONS } from "@/lib/rules";
import { page } from "@/lib/session";

export const metadata: Metadata = { title: "Automation" };

export default async function AutomationPage() {
  const s = await page("admin");
  return (
    <>
      <PageHeader title="Automation" description="Rules the app follows for you. Changes apply immediately." />
      <Card flush className="max-w-3xl">
        <ul>{AUTOMATIONS.map((a) => (
          <li key={a.key} className="flex items-start justify-between gap-6 border-t border-line px-5 py-5 first:border-0">
            <div><p className="text-muted">When {a.when.charAt(0).toLowerCase() + a.when.slice(1)}</p><p className="mt-0.5 text-[15px] font-medium">{a.then}</p><p className="mt-1.5 text-[13px] text-muted">{a.note}</p></div>
            <ToggleSwitch kind="automation" name={a.key} label={a.then} on={s.settings.automations[a.key] !== false} />
          </li>
        ))}</ul>
      </Card>
    </>
  );
}
