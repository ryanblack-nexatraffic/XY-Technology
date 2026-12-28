import type { Metadata } from "next";
import { AdminDashboard, OperationsDashboard, SalesDashboard } from "./views";
import { page, read } from "@/lib/session";
import type { Dashboard } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const s = await page();
  const d = await read<Dashboard>(s.client.rpc("dashboard"));
  return s.user.role === "admin" ? <AdminDashboard s={s} d={d} /> : s.user.role === "sales" ? <SalesDashboard s={s} d={d} /> : <OperationsDashboard s={s} d={d} />;
}
