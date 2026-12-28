import type { ReactNode } from "react";
import { AppProvider } from "@/components/app-context";
import { Shell } from "@/components/shell";
import { session } from "@/lib/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, settings, company, members, stages, lookups, today } = await session();
  // Company targets and thresholds stay on the server for everyone except the Admin.
  const visible = user.role === "admin" ? settings : { ...settings, company_monthly_target: 0, large_expense_threshold: 0, high_value_lead_threshold: 0, alerts: {} };
  return (
    <AppProvider value={{ user, settings: visible, company, members, stages, lookups, today }}>
      <Shell>{children}</Shell>
    </AppProvider>
  );
}
