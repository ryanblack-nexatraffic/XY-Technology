export type Role = "admin" | "sales" | "operations";
export type StageKind = "new" | "submitted" | "assigned" | "custom" | "correction" | "review" | "completed";
export type TaxLine = { label: string; rate: number | null; amount: number };
export type TaxComponent = { label: string; share: number };

export type Settings = {
  org_id: string; currency_code: string | null; number_locale: string; money_decimals: number | null; timezone: string | null;
  fiscal_year_start_month: number | null; phone_country_code: string | null; tax_label: string | null; default_tax_rate: number | null;
  tax_components: TaxComponent[]; tax_id_label: string | null; tax_id_value: string | null; pnl_includes_tax: boolean;
  tagline: string | null; address: string | null; contact_email: string | null; contact_phone: string | null; record_prefix: string;
  company_monthly_target: number; large_expense_threshold: number; high_value_lead_threshold: number;
  sale_documents: string[]; job_checklist: string[]; alerts: Record<string, boolean>; automations: Record<string, boolean>; setup_completed_at: string | null;
};
export type Profile = { id: string; org_id: string; full_name: string; email: string; role: Role; active: boolean; must_change_password: boolean; monthly_target: number; created_at: string };
export type Member = { id: string; full_name: string; role: Role; active: boolean };
export type Stage = { id: string; name: string; kind: StageKind; position: number; archived: boolean };
export type LookupKind = "expense_category" | "payment_method" | "payment_account" | "lead_source";
export type Lookup = { id: string; kind: LookupKind; name: string; weight: number; position: number; active: boolean };

export type Service = { id: string; code: string; type: string; name: string; description: string; category: string; price: number; tax_rate: number; tax_code: string; expected_days: number; active: boolean };
export type Scheme = { id: string; code: string; name: string; type: string; description: string; eligibility: string; benefit: string; documents: string; fee: number; tax_rate: number; link: string; verified_on: string | null; active: boolean };
export type Lead = { id: string; code: string; name: string; phone: string; source: string; service_id: string | null; interest: string; value: number; stage: string; owner_id: string; created_at: string; score: number };
export type Customer = { id: string; code: string; name: string; phone: string; email: string; owner_id: string; lead_id: string | null; created_at: string; sale_count: number; billed: number; pending: number; last_sale_on: string | null };
export type Quote = { id: string; code: string; owner_id: string; lead_id: string | null; lead_code: string | null; customer_name: string; phone: string; email: string; issued_on: string; valid_until: string; notes: string; status: string; taxable: number; tax_total: number; tax_lines: TaxLine[]; grand_total: number; line_count: number; unsold_count: number; expired: boolean };
export type QuoteLine = { id: string; service_id: string; service_code: string; service_name: string; unit_price: number; tax_rate: number; qty: number; discount: number; taxable: number; tax_total: number; sale_id: string | null };
export type Sale = {
  id: string; code: string; sold_at: string; sold_on: string; owner_id: string; customer_id: string; customer_name: string; customer_phone: string; customer_email: string;
  service_code: string; service_name: string; unit_price: number; tax_rate: number; qty: number; discount: number; taxable: number; tax_total: number; tax_lines: TaxLine[];
  grand_total: number; amount_paid: number; amount_pending: number; payment_status: string; payment_method: string; payment_account: string; notes: string;
  lead_id: string | null; quote_id: string | null; job_id: string; job_code: string; stage: string; stage_kind: StageKind; progress: number; overdue: boolean;
};
export type Job = { id: string; code: string; sale_id: string; sale_code: string; sold_at: string; service_code: string; service_name: string; sales_owner_id: string; assigned_to: string | null; stage_id: string; stage: string; stage_kind: StageKind; progress: number; started_on: string | null; due_on: string | null; updated_at: string; overdue: boolean };
export type Doc = { id: string; origin: string; label: string; file_name: string; mime: string; size_bytes: number; uploaded_name: string; created_at: string; sale_id: string | null; expense_id: string | null };
export type Task = { id: string; code: string; title: string; type: string; assigned_to: string; lead_id: string | null; lead_code: string | null; lead_name: string | null; due_on: string; done: boolean; state: "Completed" | "Overdue" | "Today" | "Upcoming" };
export type Expense = { id: string; code: string; spent_on: string; category: string; description: string; vendor: string; amount: number; tax_rate: number; tax_total: number; total: number; payment_method: string; payment_account: string; status: string; approved_by: string | null; approved_at: string | null; created_name: string; created_at: string; documents?: { id: string; file_name: string }[] };
export type Payment = { id: string; amount: number; method: string; account: string; recorded_name: string; paid_on: string };
export type Uploaded = { path: string; file_name: string };

export type Dashboard = {
  today: string;
  sales: { today: number; week: number; month: number; year: number; total: number; taxable: number; count: number; month_count: number; unpaid: number; received: number; pending: number };
  jobs: { total: number; completed: number; open: number; unassigned: number; correction: number; newly_assigned: number; in_operations: number; overdue: number; assigned_today: number };
  stages: { id: string; name: string; kind: StageKind; count: number }[];
  expenses: { approved: number; approved_net: number; pending: number; pending_count: number };
  leads: { total: number; won: number; lost: number; pipeline: number; won_value: number; hot: number };
  lead_stages: Record<string, number>;
  quotes: { total: number; sent: number; won: number; open_value: number; to_convert: number };
  tasks: { today: number; overdue: number; pending: number; completed: number };
  overdue_by_member: Record<string, number>;
  by_member: { id: string; count: number; amount: number; month: number }[];
  top_services: { name: string; amount: number; count: number }[];
  months: { month: string; amount: number }[];
};

export const LEAD_STAGES = ["New Lead", "Contacted", "Qualified", "Proposal Sent", "Negotiation", "Won", "Lost"] as const;
export const HOT_SCORE = 60;
export const ROLE_LABEL: Record<Role, string> = { admin: "Admin", sales: "Sales", operations: "Operations" };
