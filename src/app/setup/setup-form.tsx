"use client";
import { useRouter } from "next/navigation";
import { CompanyForm, type CompanyOptions } from "@/components/features/settings";
import type { Settings } from "@/lib/types";

export function SetupForm(props: { settings: Settings; company: string; options: CompanyOptions }) {
  const router = useRouter();
  return <CompanyForm {...props} setup then={() => router.push("/dashboard")} />;
}
