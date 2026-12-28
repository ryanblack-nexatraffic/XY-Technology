import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Mark } from "@/components/brand";
import { Notice } from "@/components/ui";
import { params, type Search } from "@/lib/query";
import { currentProfile } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Search }) {
  const { get } = await params(searchParams);
  const user = await currentProfile();
  if (user?.active) redirect("/dashboard");
  return (
    <main className="grid min-h-[100dvh] lg:grid-cols-[5fr_6fr]">
      <aside className="hidden flex-col justify-between bg-[#4a3044] p-12 text-[#f6eef4] lg:flex">
        <div className="flex items-center gap-3"><Mark className="bg-[#f6eef4] text-[#4a3044]" /><span className="font-semibold tracking-tight">XY Technology</span></div>
        <div className="max-w-md">
          <p className="text-4xl font-semibold leading-[1.12] tracking-tight">Every lead, sale and job in one place.</p>
          <p className="mt-4 max-w-[38ch] text-base leading-relaxed text-[#dccbd7]">Sales closes the deal, operations delivers it, and everyone sees where it stands.</p>
        </div>
      </aside>
      <div className="flex items-center px-5 py-12 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          <Mark className="mb-8 lg:hidden" />
          <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1.5 text-muted">Use the email and password your Admin gave you.</p>
          {(get("inactive") || user) && <Notice tone="bad" className="mt-5">This account is not active. Please contact your Admin.</Notice>}
          <LoginForm />
          <p className="mt-6 text-[13px] text-muted">Forgot your password? Your Admin can reset it from the Members page.</p>
        </div>
      </div>
    </main>
  );
}
