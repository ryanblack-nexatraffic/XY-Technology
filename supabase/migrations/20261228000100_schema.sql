-- XY Technology: tables, constraints and indexes.
--
-- Security model
--   * Every table has RLS on. Signed-in users only ever get SELECT, filtered by role.
--   * No role has INSERT, UPDATE or DELETE on business tables. All writes go through the
--     checked functions in the later migrations.
--   * Every row carries org_id, so one company or several can be supported later without a
--     data migration. The application currently exposes a single company.

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated, service_role;

alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from public, anon, authenticated;
alter default privileges in schema app revoke execute on functions from public;

create type public.app_role as enum ('admin', 'sales', 'operations');
create type public.stage_kind as enum ('new', 'submitted', 'assigned', 'custom', 'correction', 'review', 'completed');
create type public.lookup_kind as enum ('expense_category', 'payment_method', 'payment_account', 'lead_source');

-- ---------------------------------------------------------------- company and people

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);

create table public.org_settings (
  org_id uuid primary key references public.organizations on delete cascade,
  -- Undecided business configuration: stays null until an Admin completes setup.
  currency_code text check (currency_code ~ '^[A-Z]{3}$'),
  number_locale text not null default 'en',
  money_decimals smallint check (money_decimals between 0 and 3),
  timezone text,
  fiscal_year_start_month smallint check (fiscal_year_start_month between 1 and 12),
  phone_country_code text check (phone_country_code ~ '^[0-9]{1,4}$'),
  tax_label text check (length(tax_label) between 1 and 20),
  default_tax_rate numeric(6,3) check (default_tax_rate between 0 and 100),
  tax_components jsonb not null default '[]',
  tax_id_label text,
  tax_id_value text,
  pnl_includes_tax boolean not null default true,
  -- Printed on quotations and invoices.
  tagline text,
  address text,
  contact_email text,
  contact_phone text,
  record_prefix text not null default 'XY' check (record_prefix ~ '^[A-Z0-9]{1,8}$'),
  -- Business rules carried over from the prototype, all editable by an Admin.
  company_monthly_target numeric(14,2) not null default 0 check (company_monthly_target >= 0),
  large_expense_threshold numeric(14,2) not null default 10000 check (large_expense_threshold >= 0),
  high_value_lead_threshold numeric(14,2) not null default 15000 check (high_value_lead_threshold >= 0),
  sale_documents text[] not null default array['Aadhaar Card', 'PAN Card', 'Company Incorporation Certificate', 'GST Certificate'],
  job_checklist text[] not null default array['PAN Card', 'Aadhaar', 'Business Info', 'Address Proof'],
  alerts jsonb not null default '{}',
  automations jsonb not null default '{"assign_leads":true,"won_follow_up":true,"payment_reminder":true,"overdue_notice":true}',
  setup_completed_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  org_id uuid not null references public.organizations on delete restrict,
  full_name text not null check (length(btrim(full_name)) between 1 and 100),
  email text not null,
  role public.app_role not null,
  active boolean not null default true,
  must_change_password boolean not null default true,
  monthly_target numeric(14,2) not null default 0 check (monthly_target >= 0),
  created_at timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));
create index profiles_org_idx on public.profiles (org_id, role);

create table public.lookups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  kind public.lookup_kind not null,
  name text not null check (length(btrim(name)) between 1 and 80),
  weight smallint not null default 10 check (weight between 0 and 100),
  position integer not null default 0,
  active boolean not null default true
);
create unique index lookups_name_key on public.lookups (org_id, kind, lower(name));

create table public.job_stages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  kind public.stage_kind not null default 'custom',
  position integer not null,
  archived boolean not null default false
);
create unique index job_stages_name_key on public.job_stages (org_id, lower(name)) where not archived;
create unique index job_stages_kind_key on public.job_stages (org_id, kind) where kind <> 'custom';

create table app.counters (
  org_id uuid not null references public.organizations on delete cascade,
  key text not null,
  value bigint not null,
  primary key (org_id, key)
);

-- ---------------------------------------------------------------- catalogue

create table public.services (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  code text not null check (length(btrim(code)) between 1 and 30),
  type text not null default 'Service' check (type in ('Service', 'Product')),
  name text not null check (length(btrim(name)) between 1 and 160),
  description text not null default '' check (length(description) <= 2000),
  category text not null default 'General' check (length(category) <= 80),
  price numeric(14,2) not null check (price >= 0),
  tax_rate numeric(6,3) not null check (tax_rate between 0 and 100),
  tax_code text not null default '' check (length(tax_code) <= 20),
  expected_days smallint not null default 5 check (expected_days between 0 and 1000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index services_code_key on public.services (org_id, upper(code));

create table public.schemes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  code text not null check (length(btrim(code)) between 1 and 30),
  name text not null check (length(btrim(name)) between 1 and 160),
  type text not null check (type in ('Loan', 'Subsidy', 'Credit Support', 'Grant', 'Other')),
  description text not null default '' check (length(description) <= 2000),
  eligibility text not null default '' check (length(eligibility) <= 2000),
  benefit text not null default '' check (length(benefit) <= 2000),
  documents text not null default '' check (length(documents) <= 2000),
  fee numeric(14,2) not null default 0 check (fee >= 0),
  tax_rate numeric(6,3) not null default 0 check (tax_rate between 0 and 100),
  link text not null default '' check (link = '' or link ~* '^https?://'),
  verified_on date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index schemes_code_key on public.schemes (org_id, upper(code));

-- ---------------------------------------------------------------- CRM

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  code text not null,
  name text not null check (length(btrim(name)) between 1 and 160),
  phone text not null default '' check (length(phone) <= 30),
  source text not null,
  service_id uuid references public.services on delete set null,
  interest text not null default '',
  value numeric(14,2) not null default 0 check (value >= 0),
  stage text not null default 'New Lead'
    check (stage in ('New Lead', 'Contacted', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Lost')),
  owner_id uuid not null references public.profiles on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, code)
);
create index leads_owner_idx on public.leads (org_id, owner_id, stage);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  code text not null,
  name text not null check (length(btrim(name)) between 1 and 160),
  phone text not null default '' check (length(phone) <= 30),
  email text not null default '' check (length(email) <= 254),
  owner_id uuid not null references public.profiles on delete restrict,
  lead_id uuid references public.leads on delete set null,
  created_at timestamptz not null default now(),
  unique (org_id, code)
);
create index customers_owner_idx on public.customers (org_id, owner_id);
create index customers_lead_idx on public.customers (lead_id);

create table public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  customer_id uuid not null references public.customers on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  author_id uuid references public.profiles on delete set null,
  author_name text not null,
  created_at timestamptz not null default now()
);
create index customer_notes_customer_idx on public.customer_notes (customer_id, created_at desc);

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  code text not null,
  owner_id uuid not null references public.profiles on delete restrict,
  lead_id uuid references public.leads on delete set null,
  customer_name text not null check (length(btrim(customer_name)) between 1 and 160),
  phone text not null default '' check (length(phone) <= 30),
  email text not null default '' check (length(email) <= 254),
  issued_on date not null,
  valid_until date not null,
  notes text not null default '' check (length(notes) <= 4000),
  status text not null default 'Draft' check (status in ('Draft', 'Sent', 'Accepted', 'Rejected', 'Converted')),
  taxable numeric(14,2) not null default 0,
  tax_total numeric(14,2) not null default 0,
  tax_lines jsonb not null default '[]',
  grand_total numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  unique (org_id, code)
);
create index quotes_owner_idx on public.quotes (org_id, owner_id, status);
create index quotes_lead_idx on public.quotes (lead_id);

-- ---------------------------------------------------------------- sales and delivery

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  code text not null,
  request_id uuid not null,
  sold_at timestamptz not null default now(),
  sold_on date not null,
  owner_id uuid not null references public.profiles on delete restrict,
  customer_id uuid not null references public.customers on delete restrict,
  customer_name text not null,
  customer_phone text not null default '',
  customer_email text not null default '',
  service_id uuid not null references public.services on delete restrict,
  service_code text not null,
  service_name text not null,
  category text not null,
  -- Price and rate are copied at the time of sale; later catalogue edits never touch them.
  unit_price numeric(14,2) not null check (unit_price >= 0),
  tax_rate numeric(6,3) not null,
  qty integer not null check (qty between 1 and 100000),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  taxable numeric(14,2) not null check (taxable >= 0),
  tax_total numeric(14,2) not null check (tax_total >= 0),
  tax_lines jsonb not null default '[]',
  grand_total numeric(14,2) not null check (grand_total >= 0),
  amount_paid numeric(14,2) not null default 0,
  amount_pending numeric(14,2) generated always as (grand_total - amount_paid) stored,
  payment_status text generated always as (
    case when amount_paid >= grand_total then 'Paid' when amount_paid > 0 then 'Partial' else 'Pending' end
  ) stored,
  payment_method text not null,
  payment_account text not null default '',
  notes text not null default '' check (length(notes) <= 4000),
  lead_id uuid references public.leads on delete set null,
  quote_id uuid references public.quotes on delete set null,
  unique (org_id, code),
  unique (org_id, request_id),
  check (amount_paid between 0 and grand_total)
);
create index sales_owner_idx on public.sales (org_id, owner_id, sold_on desc);
create index sales_date_idx on public.sales (org_id, sold_on desc);
create index sales_customer_idx on public.sales (customer_id);

create table public.quote_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  quote_id uuid not null references public.quotes on delete cascade,
  position smallint not null,
  service_id uuid not null references public.services on delete restrict,
  service_code text not null,
  service_name text not null,
  unit_price numeric(14,2) not null check (unit_price >= 0),
  tax_rate numeric(6,3) not null,
  qty integer not null check (qty between 1 and 100000),
  discount numeric(14,2) not null default 0 check (discount >= 0),
  taxable numeric(14,2) not null check (taxable >= 0),
  tax_total numeric(14,2) not null,
  sale_id uuid references public.sales on delete set null
);
create index quote_lines_quote_idx on public.quote_lines (quote_id, position);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  sale_id uuid not null references public.sales on delete cascade,
  request_id uuid not null,
  amount numeric(14,2) not null check (amount > 0),
  method text not null,
  account text not null default '',
  recorded_by uuid references public.profiles on delete set null,
  recorded_name text not null,
  paid_on date not null,
  created_at timestamptz not null default now(),
  unique (org_id, request_id)
);
create index payments_sale_idx on public.payments (sale_id);

-- Operations staff never get access to the sales table, so a job carries the few
-- non-financial facts about its sale that they need.
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  code text not null,
  sale_id uuid not null unique references public.sales on delete cascade,
  sale_code text not null,
  sold_at timestamptz not null,
  service_code text not null,
  service_name text not null,
  sales_owner_id uuid not null references public.profiles on delete restrict,
  assigned_to uuid references public.profiles on delete restrict,
  stage_id uuid not null references public.job_stages on delete restrict,
  progress smallint not null default 0 check (progress between 0 and 100),
  started_on date,
  due_on date,
  updated_at timestamptz not null default now(),
  unique (org_id, code)
);
create index jobs_assigned_idx on public.jobs (org_id, assigned_to);
create index jobs_sales_owner_idx on public.jobs (org_id, sales_owner_id);
create index jobs_stage_idx on public.jobs (stage_id);

create table public.job_checklist (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  job_id uuid not null references public.jobs on delete cascade,
  position smallint not null,
  label text not null,
  status text not null default 'Missing' check (status in ('Missing', 'Received', 'Verified', 'Rejected'))
);
create index job_checklist_job_idx on public.job_checklist (job_id, position);

create table public.job_remarks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  job_id uuid not null references public.jobs on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  author_id uuid references public.profiles on delete set null,
  author_name text not null,
  created_at timestamptz not null default now()
);
create index job_remarks_job_idx on public.job_remarks (job_id, created_at desc);

create table public.job_events (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations on delete cascade,
  job_id uuid not null references public.jobs on delete cascade,
  event text not null,
  actor_name text not null,
  created_at timestamptz not null default now()
);
create index job_events_job_idx on public.job_events (job_id, id desc);

-- ---------------------------------------------------------------- money out

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  code text not null,
  spent_on date not null,
  category text not null,
  description text not null default '' check (length(description) <= 2000),
  vendor text not null check (length(btrim(vendor)) between 1 and 160),
  amount numeric(14,2) not null check (amount > 0),
  tax_rate numeric(6,3) not null default 0 check (tax_rate between 0 and 100),
  tax_total numeric(14,2) not null default 0,
  total numeric(14,2) not null,
  payment_method text not null,
  payment_account text not null default '',
  status text not null default 'Pending' check (status in ('Pending', 'Approved')),
  approved_by text,
  approved_at timestamptz,
  created_by uuid references public.profiles on delete set null,
  created_name text not null,
  created_at timestamptz not null default now(),
  unique (org_id, code)
);
create index expenses_date_idx on public.expenses (org_id, spent_on desc);

-- ---------------------------------------------------------------- files, tasks, logs

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  sale_id uuid references public.sales on delete cascade,
  expense_id uuid references public.expenses on delete cascade,
  origin text not null check (origin in ('sale', 'correction', 'operations', 'receipt')),
  label text not null default '',
  file_name text not null check (length(file_name) between 1 and 200),
  path text not null unique,
  mime text not null,
  size_bytes bigint not null,
  uploaded_by uuid references public.profiles on delete set null,
  uploaded_name text not null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(sale_id, expense_id) = 1)
);
create index documents_sale_idx on public.documents (sale_id);
create index documents_expense_idx on public.documents (expense_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations on delete cascade,
  code text not null,
  title text not null check (length(btrim(title)) between 1 and 200),
  type text not null check (type in ('Call', 'Meeting', 'Follow-up')),
  assigned_to uuid not null references public.profiles on delete restrict,
  lead_id uuid references public.leads on delete set null,
  due_on date not null,
  done boolean not null default false,
  created_at timestamptz not null default now(),
  unique (org_id, code)
);
create index tasks_assigned_idx on public.tasks (org_id, assigned_to, done, due_on);

create table public.audit_log (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations on delete cascade,
  actor_id uuid references public.profiles on delete set null,
  actor_name text not null,
  action text not null,
  record_ref text not null,
  old_value text not null default '',
  new_value text not null default '',
  created_at timestamptz not null default now()
);
create index audit_log_idx on public.audit_log (org_id, id desc);

create table app.ai_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index ai_requests_idx on app.ai_requests (user_id, created_at desc);
