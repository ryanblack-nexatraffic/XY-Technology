import type { Metadata } from "next";
import { CompanyForm, DocumentListsForm, LookupEditor, StageEditor } from "@/components/features/settings";
import { Segmented } from "@/components/segmented";
import { PageHeader } from "@/components/ui";
import { companyOptions } from "@/lib/options";
import { params, type Search } from "@/lib/query";
import { page } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };
const TABS = [["company", "Company, tax and targets"], ["stages", "Operations stages"], ["lists", "Lists"], ["documents", "Documents"]] as const;

export default async function SettingsPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin");
  const { get } = await params(searchParams);
  const tab = TABS.find(([k]) => k === get("tab"))?.[0] ?? "company", x = s.settings;
  const list = (kind: string) => s.lookups.filter((l) => l.kind === kind && l.active);
  return (
    <>
      <PageHeader title="Settings" />
      <div className="mb-5"><Segmented label="Settings sections" items={TABS.map(([k, label]) => ({ href: k === "company" ? "/settings" : `/settings?tab=${k}`, label, active: tab === k }))} /></div>
      <div className="max-w-4xl">
        {tab === "company" && <CompanyForm settings={x} company={s.company} options={companyOptions({ currency: x.currency_code, timezone: x.timezone, locale: x.number_locale })} />}
        {tab === "stages" && <StageEditor stages={s.stages.filter((st) => !st.archived)} />}
        {tab === "lists" && <div className="grid gap-5 md:grid-cols-2 md:[&>*]:self-start">
          <LookupEditor kind="lead_source" title="Lead sources" description="Where enquiries come from. The weight feeds the lead score." items={list("lead_source")} />
          <LookupEditor kind="expense_category" title="Expense categories" description="Used to group spending." items={list("expense_category")} />
          <LookupEditor kind="payment_method" title="Payment methods" description="How money is paid or received." items={list("payment_method")} />
          <LookupEditor kind="payment_account" title="Payment accounts" description="Where money goes to or comes from." items={list("payment_account")} />
        </div>}
        {tab === "documents" && <DocumentListsForm key={x.sale_documents.join() + x.job_checklist.join()} sale={x.sale_documents} checklist={x.job_checklist} />}
      </div>
    </>
  );
}
