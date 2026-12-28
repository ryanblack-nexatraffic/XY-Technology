import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PublicFrame } from "@/components/brand";
import { SignOutButton } from "@/components/sign-out";
import { companyOptions } from "@/lib/options";
import { session } from "@/lib/session";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Set up your company" };

export default async function SetupPage() {
  const { user, settings, company } = await session();
  if (settings.setup_completed_at) redirect("/dashboard");
  if (user.role !== "admin") return (
    <PublicFrame><h1 className="text-2xl font-semibold tracking-tight">Almost ready</h1><p className="mb-6 mt-2 text-muted">Your Admin still needs to finish setting up the company. Please try again a little later.</p><SignOutButton /></PublicFrame>
  );
  return (
    <PublicFrame wide>
      <h1 className="text-2xl font-semibold tracking-tight">Set up your company</h1>
      <p className="mb-6 mt-1.5 max-w-[60ch] text-muted">Nothing here is assumed for you. Choose the currency, tax and dates your company uses. You can change most of these later in Settings.</p>
      <SetupForm settings={settings} company={company} options={companyOptions()} />
      <div className="mt-4"><SignOutButton /></div>
    </PublicFrame>
  );
}
