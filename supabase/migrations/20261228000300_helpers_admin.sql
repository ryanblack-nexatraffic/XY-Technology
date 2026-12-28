-- Shared internals, then the write functions for settings, people and the catalogue.
--
-- Error convention: P0001 carries a message that is safe to show to the person;
-- 42501 means the caller's role or ownership does not allow the action.

create function app.fail(p_message text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = p_message;
end $$;

create function app.deny(p_message text default 'You do not have permission to do this.') returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '42501', message = p_message;
end $$;

-- The one entry check used by every write function.
create function app.me(variadic p_roles public.app_role[]) returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare v public.profiles;
begin
  select * into v from public.profiles
  where id = auth.uid() and active and not must_change_password;
  if v.id is null or not v.role = any (p_roles) then perform app.deny(); end if;
  return v;
end $$;

create function app.settings(p_org uuid) returns public.org_settings
language plpgsql stable security definer set search_path = '' as $$
declare v public.org_settings;
begin
  select * into v from public.org_settings where org_id = p_org;
  if v.setup_completed_at is null then
    perform app.fail('Company setup is not complete. An Admin needs to choose the currency and tax rules first.');
  end if;
  return v;
end $$;

create function app.today(p_org uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select timezone from public.org_settings where org_id = p_org), 'UTC'))::date
$$;

create function app.audit(p_me public.profiles, p_action text, p_ref text, p_old text, p_new text) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (org_id, actor_id, actor_name, action, record_ref, old_value, new_value)
  values (p_me.org_id, p_me.id, p_me.full_name, p_action, p_ref, coalesce(p_old, ''), coalesce(p_new, ''))
$$;

create function app.next_number(p_org uuid, p_key text, p_start bigint default 1) returns bigint
language sql security definer set search_path = '' as $$
  insert into app.counters as c (org_id, key, value) values (p_org, p_key, p_start)
  on conflict (org_id, key) do update set value = c.value + 1
  returning value
$$;

create function app.norm_phone(p text) returns text
language sql immutable set search_path = '' as $$
  select case when length(regexp_replace(coalesce(p, ''), '\D', '', 'g')) >= 10
    then right(regexp_replace(p, '\D', '', 'g'), 10) else null end
$$;

-- Splits a tax amount across the configured components. The last one takes the rounding remainder.
create function app.split_tax(p_total numeric, p_rate numeric, p_label text, p_components jsonb, p_decimals int) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare v_out jsonb := '[]'; v_left numeric := p_total; v_amount numeric; v_n int := jsonb_array_length(p_components); i int := 0; c jsonb;
begin
  if v_n = 0 then
    return jsonb_build_array(jsonb_build_object('label', p_label, 'rate', p_rate, 'amount', p_total));
  end if;
  for c in select value from jsonb_array_elements(p_components) loop
    i := i + 1;
    v_amount := case when i = v_n then v_left else round(p_total * (c->>'share')::numeric / 100, p_decimals) end;
    v_left := v_left - v_amount;
    v_out := v_out || jsonb_build_object('label', c->>'label',
      'rate', case when p_rate is null then null else round(p_rate * (c->>'share')::numeric / 100, 3) end, 'amount', v_amount);
  end loop;
  return v_out;
end $$;

create function app.money(p numeric, p_org uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select currency_code || ' ' from public.org_settings where org_id = p_org), '')
    || trim(to_char(p, 'FM999G999G999G990D00'))
$$;

create function app.check_lookup(p_org uuid, p_kind public.lookup_kind, p_name text, p_label text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  select name into v from public.lookups where org_id = p_org and kind = p_kind and active and lower(name) = lower(btrim(p_name));
  if v is null then perform app.fail('Choose a valid ' || p_label || '.'); end if;
  return v;
end $$;

-- An account is required once the company has at least one to choose from.
create function app.check_account(p_org uuid, p_name text) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(btrim(p_name), '') = '' then
    if exists (select 1 from public.lookups where org_id = p_org and kind = 'payment_account' and active) then
      perform app.fail('Choose a payment account.');
    end if;
    return '';
  end if;
  return app.check_lookup(p_org, 'payment_account', p_name, 'payment account');
end $$;

-- ---------------------------------------------------------------- first company and Admin

-- Run once by scripts/create-first-admin.mjs with the secret key. No public sign-up exists.
create function public.bootstrap_company(p_user uuid, p_company text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_email text;
begin
  lock table public.organizations in exclusive mode;
  if exists (select 1 from public.organizations) then
    perform app.fail('A company already exists. Add more people from Members.');
  end if;
  select email into v_email from auth.users where id = p_user;
  if v_email is null then perform app.fail('That sign-in account does not exist.'); end if;

  insert into public.organizations (name) values (btrim(p_company)) returning id into v_org;
  insert into public.org_settings (org_id) values (v_org);
  insert into public.profiles (id, org_id, full_name, email, role) values (p_user, v_org, btrim(p_name), v_email, 'admin');

  insert into public.job_stages (org_id, name, kind, position) values
    (v_org, 'New', 'new', 1), (v_org, 'Submitted', 'submitted', 2), (v_org, 'Assigned', 'assigned', 3),
    (v_org, 'In Progress', 'custom', 4), (v_org, 'Correction Required', 'correction', 5),
    (v_org, 'Under Review', 'review', 6), (v_org, 'Completed', 'completed', 7);
  insert into public.lookups (org_id, kind, name, position, weight)
    select v_org, 'expense_category'::public.lookup_kind, n, i, 10 from unnest(array['Office Rent', 'Salaries', 'Software Subscriptions',
      'Marketing Spend', 'Travel', 'Utilities', 'Vendor Payment', 'Misc']) with ordinality x(n, i)
    union all
    select v_org, 'payment_method'::public.lookup_kind, n, i, 10 from unnest(array['Cash', 'UPI', 'Netbanking']) with ordinality x(n, i)
    union all
    select v_org, 'lead_source'::public.lookup_kind, n, i, w from unnest(array['Website', 'Facebook', 'Google Ads', 'WhatsApp', 'Manual'],
      array[20, 15, 25, 20, 10]) with ordinality x(n, w, i);
  return v_org;
end $$;

-- Called by the server after it has set a new password for the signed-in member.
create function public.clear_password_flag(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set must_change_password = false where id = p_user
$$;

-- ---------------------------------------------------------------- company settings

create function public.save_settings(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); s public.org_settings; v_name text; v_has_money boolean; v_sum numeric; c jsonb;
begin
  select * into s from public.org_settings where org_id = me.org_id for update;
  v_name := btrim(coalesce(p->>'company_name', ''));
  if v_name = '' then perform app.fail('Company name is required.'); end if;

  v_has_money := exists (select 1 from public.sales where org_id = me.org_id)
    or exists (select 1 from public.quotes where org_id = me.org_id)
    or exists (select 1 from public.expenses where org_id = me.org_id);
  if v_has_money and (upper(p->>'currency_code') is distinct from s.currency_code
      or (p->>'money_decimals')::smallint is distinct from s.money_decimals) then
    perform app.fail('Currency and rounding cannot change after quotations, sales or expenses exist.');
  end if;
  if coalesce(p->>'currency_code', '') !~* '^[a-z]{3}$' then perform app.fail('Enter a three-letter currency code.'); end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p->>'timezone') then
    perform app.fail('Choose a valid time zone.');
  end if;
  if btrim(coalesce(p->>'tax_label', '')) = '' then perform app.fail('Enter a name for the tax, for example GST or VAT.'); end if;
  if (p->>'default_tax_rate')::numeric not between 0 and 100 then perform app.fail('Tax rate must be between 0 and 100.'); end if;

  if jsonb_array_length(coalesce(p->'tax_components', '[]')) > 0 then
    v_sum := 0;
    for c in select value from jsonb_array_elements(p->'tax_components') loop
      if btrim(coalesce(c->>'label', '')) = '' or (c->>'share')::numeric <= 0 then
        perform app.fail('Every tax component needs a name and a share above zero.');
      end if;
      v_sum := v_sum + (c->>'share')::numeric;
    end loop;
    if v_sum <> 100 then perform app.fail('Tax component shares must add up to 100%.'); end if;
  end if;

  update public.organizations set name = v_name where id = me.org_id;
  update public.org_settings set
    currency_code = upper(p->>'currency_code'),
    number_locale = coalesce(nullif(btrim(p->>'number_locale'), ''), 'en'),
    money_decimals = (p->>'money_decimals')::smallint,
    timezone = p->>'timezone',
    fiscal_year_start_month = (p->>'fiscal_year_start_month')::smallint,
    phone_country_code = nullif(regexp_replace(coalesce(p->>'phone_country_code', ''), '\D', '', 'g'), ''),
    tax_label = btrim(p->>'tax_label'),
    default_tax_rate = (p->>'default_tax_rate')::numeric,
    tax_components = coalesce(p->'tax_components', '[]'),
    tax_id_label = nullif(btrim(p->>'tax_id_label'), ''),
    tax_id_value = nullif(btrim(p->>'tax_id_value'), ''),
    pnl_includes_tax = coalesce((p->>'pnl_includes_tax')::boolean, s.pnl_includes_tax),
    tagline = nullif(btrim(p->>'tagline'), ''),
    address = nullif(btrim(p->>'address'), ''),
    contact_email = nullif(btrim(p->>'contact_email'), ''),
    contact_phone = nullif(btrim(p->>'contact_phone'), ''),
    company_monthly_target = coalesce((p->>'company_monthly_target')::numeric, s.company_monthly_target),
    large_expense_threshold = coalesce((p->>'large_expense_threshold')::numeric, s.large_expense_threshold),
    high_value_lead_threshold = coalesce((p->>'high_value_lead_threshold')::numeric, s.high_value_lead_threshold),
    setup_completed_at = coalesce(s.setup_completed_at, now()),
    updated_at = now()
  where org_id = me.org_id;
  perform app.audit(me, 'Settings changes', 'Company', '', v_name);
end $$;

create function public.save_document_lists(p_sale_documents text[], p_job_checklist text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); s public.org_settings; a text[]; b text[];
begin
  select * into s from public.org_settings where org_id = me.org_id for update;
  select coalesce(array_agg(btrim(x)), '{}') into a from unnest(p_sale_documents) x where btrim(x) <> '';
  select coalesce(array_agg(btrim(x)), '{}') into b from unnest(p_job_checklist) x where btrim(x) <> '';
  if cardinality(a) > 15 or cardinality(b) > 25 then perform app.fail('That is too many entries.'); end if;
  if cardinality(a) <> (select count(distinct lower(x)) from unnest(a) x) then perform app.fail('Document names must be different from each other.'); end if;
  update public.org_settings set sale_documents = a, job_checklist = b, updated_at = now() where org_id = me.org_id;
  perform app.audit(me, 'Settings changes', 'Document lists',
    array_to_string(s.sale_documents, ', ') || ' / ' || array_to_string(s.job_checklist, ', '),
    array_to_string(a, ', ') || ' / ' || array_to_string(b, ', '));
end $$;

create function public.set_alert(p_key text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin');
begin
  if p_key not in ('newSale', 'newAssignment', 'correction', 'completed', 'overdue', 'expensePending',
                   'paymentPending', 'large', 'missing', 'target') then perform app.fail('Unknown alert.'); end if;
  update public.org_settings set alerts = alerts || jsonb_build_object(p_key, p_on) where org_id = me.org_id;
  perform app.audit(me, 'Settings changes', 'Alert ' || p_key, (not p_on)::text, p_on::text);
end $$;

create function public.set_automation(p_key text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin');
begin
  if p_key not in ('assign_leads', 'won_follow_up', 'payment_reminder', 'overdue_notice') then perform app.fail('Unknown automation.'); end if;
  update public.org_settings set automations = automations || jsonb_build_object(p_key, p_on) where org_id = me.org_id;
  perform app.audit(me, 'Settings changes', 'Automation ' || p_key, (not p_on)::text, p_on::text);
end $$;

create function public.save_lookup(p_id uuid, p_kind public.lookup_kind, p_name text, p_weight int default 10) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); v_old public.lookups; v_name text := btrim(p_name);
begin
  if coalesce(v_name, '') = '' then perform app.fail('Name is required.'); end if;
  if p_id is null then
    if exists (select 1 from public.lookups where org_id = me.org_id and kind = p_kind and lower(name) = lower(v_name) and active) then
      perform app.fail('That name is already on the list.');
    end if;
    insert into public.lookups (org_id, kind, name, weight, position)
    values (me.org_id, p_kind, v_name, p_weight,
      (select coalesce(max(position), 0) + 1 from public.lookups where org_id = me.org_id and kind = p_kind))
    on conflict (org_id, kind, lower(name)) do update set active = true, name = excluded.name, weight = excluded.weight;
    perform app.audit(me, 'Settings changes', p_kind::text, '', '+' || v_name);
  else
    select * into v_old from public.lookups where id = p_id and org_id = me.org_id for update;
    if v_old.id is null then perform app.fail('That entry no longer exists.'); end if;
    if exists (select 1 from public.lookups where org_id = me.org_id and kind = v_old.kind and lower(name) = lower(v_name) and id <> p_id) then
      perform app.fail('That name is already on the list.');
    end if;
    update public.lookups set name = v_name, weight = p_weight where id = p_id;
    -- Leads refer to their source by name, so a rename keeps them connected.
    if v_old.kind = 'lead_source' then
      update public.leads set source = v_name where org_id = me.org_id and source = v_old.name;
    end if;
    perform app.audit(me, 'Settings changes', v_old.kind::text, v_old.name, v_name);
  end if;
end $$;

create function public.remove_lookup(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); v public.lookups;
begin
  select * into v from public.lookups where id = p_id and org_id = me.org_id for update;
  if v.id is null then perform app.fail('That entry no longer exists.'); end if;
  if v.kind <> 'payment_account' and (select count(*) from public.lookups where org_id = me.org_id and kind = v.kind and active) <= 1 then
    perform app.fail('Keep at least one entry on this list.');
  end if;
  update public.lookups set active = false where id = p_id;
  perform app.audit(me, 'Settings changes', v.kind::text, v.name, 'Removed');
end $$;

-- ---------------------------------------------------------------- operation stages

create function public.save_stage(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); v public.job_stages; v_name text := btrim(p_name);
begin
  if coalesce(v_name, '') = '' then perform app.fail('Stage name is required.'); end if;
  if exists (select 1 from public.job_stages where org_id = me.org_id and not archived and lower(name) = lower(v_name) and id is distinct from p_id) then
    perform app.fail('A stage with that name already exists.');
  end if;
  if p_id is null then
    insert into public.job_stages (org_id, name, position)
    values (me.org_id, v_name, (select coalesce(max(position), 0) + 1 from public.job_stages where org_id = me.org_id));
    perform app.audit(me, 'Settings changes', 'Operation stages', '', '+' || v_name);
  else
    select * into v from public.job_stages where id = p_id and org_id = me.org_id and not archived for update;
    if v.id is null then perform app.fail('That stage no longer exists.'); end if;
    update public.job_stages set name = v_name where id = p_id;
    perform app.audit(me, 'Settings changes', 'Operation stages', v.name, v_name);
  end if;
end $$;

create function public.move_stage(p_id uuid, p_up boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); a public.job_stages; b public.job_stages;
begin
  perform 1 from public.job_stages where org_id = me.org_id for update;
  select * into a from public.job_stages where id = p_id and org_id = me.org_id and not archived;
  if a.id is null then perform app.fail('That stage no longer exists.'); end if;
  if p_up then
    select * into b from public.job_stages where org_id = me.org_id and not archived and position < a.position order by position desc limit 1;
  else
    select * into b from public.job_stages where org_id = me.org_id and not archived and position > a.position order by position limit 1;
  end if;
  if b.id is null then return; end if;
  update public.job_stages set position = case id when a.id then b.position else a.position end where id in (a.id, b.id);
end $$;

-- Jobs already in a removed stage keep it; it only disappears from the choices.
create function public.remove_stage(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); v public.job_stages;
begin
  select * into v from public.job_stages where id = p_id and org_id = me.org_id and not archived for update;
  if v.id is null then perform app.fail('That stage no longer exists.'); end if;
  if v.kind not in ('custom', 'submitted') then
    perform app.fail('"' || v.name || '" drives the workflow and cannot be removed. You can rename or reorder it.');
  end if;
  update public.job_stages set archived = true where id = p_id;
  perform app.audit(me, 'Settings changes', 'Operation stages', v.name, 'Removed');
end $$;

-- ---------------------------------------------------------------- members

create function app.keep_one_admin(p_org uuid, p_except uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.profiles where org_id = p_org and role = 'admin' for update;
  if not exists (select 1 from public.profiles where org_id = p_org and role = 'admin' and active and id <> p_except) then
    perform app.fail('The company must keep at least one active Admin.');
  end if;
end $$;

-- The server creates the sign-in account first, then the Admin's own session registers it here.
create function public.register_member(p_user uuid, p_name text, p_role public.app_role, p_target numeric default 0) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); v_email text;
begin
  select email into v_email from auth.users where id = p_user;
  if v_email is null then perform app.fail('That sign-in account does not exist.'); end if;
  if exists (select 1 from public.profiles where id = p_user) then perform app.fail('That person is already a member.'); end if;
  insert into public.profiles (id, org_id, full_name, email, role, monthly_target)
  values (p_user, me.org_id, btrim(p_name), v_email, p_role, coalesce(p_target, 0));
  perform app.audit(me, 'User creation', v_email, '', btrim(p_name) || ' (' || p_role || ')');
end $$;

create function public.update_member(p_id uuid, p_name text, p_role public.app_role, p_target numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); v public.profiles; v_email text;
begin
  select * into v from public.profiles where id = p_id and org_id = me.org_id for update;
  if v.id is null then perform app.fail('That member no longer exists.'); end if;
  if coalesce(btrim(p_name), '') = '' then perform app.fail('Name is required.'); end if;
  if v.role = 'admin' and p_role <> 'admin' then perform app.keep_one_admin(me.org_id, p_id); end if;
  if v.role <> p_role then
    if v.role = 'operations' and exists (select 1 from public.jobs j join public.job_stages s on s.id = j.stage_id
        where j.assigned_to = p_id and s.kind <> 'completed') then
      perform app.fail('Reassign this member''s open jobs before changing their role.');
    end if;
    if v.role = 'sales' and (exists (select 1 from public.leads where owner_id = p_id and stage not in ('Won', 'Lost'))
        or exists (select 1 from public.tasks where assigned_to = p_id and not done)) then
      perform app.fail('Reassign this member''s open leads and tasks before changing their role.');
    end if;
  end if;
  select email into v_email from auth.users where id = p_id;
  update public.profiles set full_name = btrim(p_name), role = p_role, monthly_target = coalesce(p_target, 0), email = v_email where id = p_id;
  perform app.audit(me, 'User edited', v_email, v.full_name || ' (' || v.role || ', ' || v.email || ')', btrim(p_name) || ' (' || p_role || ', ' || v_email || ')');
end $$;

create function public.set_member_active(p_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); v public.profiles;
begin
  select * into v from public.profiles where id = p_id and org_id = me.org_id for update;
  if v.id is null then perform app.fail('That member no longer exists.'); end if;
  if v.id = me.id then perform app.fail('You cannot deactivate your own account.'); end if;
  if v.role = 'admin' and not p_active then perform app.keep_one_admin(me.org_id, p_id); end if;
  update public.profiles set active = p_active where id = p_id;
  perform app.audit(me, case when p_active then 'User activation' else 'User deactivation' end, v.email,
    case when v.active then 'Active' else 'Inactive' end, case when p_active then 'Active' else 'Inactive' end);
end $$;

-- Someone with records is deactivated instead, so history keeps its owner.
create function public.remove_member(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); v public.profiles;
begin
  select * into v from public.profiles where id = p_id and org_id = me.org_id for update;
  if v.id is null then perform app.fail('That member no longer exists.'); end if;
  if v.id = me.id then perform app.fail('You cannot delete your own account.'); end if;
  if v.role = 'admin' then perform app.keep_one_admin(me.org_id, p_id); end if;
  begin
    delete from public.profiles where id = p_id;
  exception when foreign_key_violation then
    update public.profiles set active = false where id = p_id;
    perform app.audit(me, 'User deactivation', v.email, 'Active', 'Inactive (delete blocked: has records)');
    return 'deactivated';
  end;
  perform app.audit(me, 'User deletion', v.email, v.full_name, 'Deleted');
  return 'deleted';
end $$;

create function public.require_password_change(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); v public.profiles;
begin
  select * into v from public.profiles where id = p_id and org_id = me.org_id;
  if v.id is null then perform app.fail('That member no longer exists.'); end if;
  if v.id = me.id then perform app.fail('Change your own password from the account menu.'); end if;
  update public.profiles set must_change_password = true where id = p_id;
  perform app.audit(me, 'Password reset', v.email, '', 'Temporary password issued');
end $$;

-- Names only. Emails and targets stay with the Admin.
create function public.member_directory() returns table (id uuid, full_name text, role public.app_role, active boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.role, p.active from public.profiles p where p.org_id = app.org_id() order by p.full_name
$$;

-- ---------------------------------------------------------------- services and schemes

create function app.write_service(me public.profiles, p_id uuid, p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare v public.services; v_code text := btrim(coalesce(p->>'code', '')); v_name text := btrim(coalesce(p->>'name', ''));
begin
  if v_code = '' or v_name = '' then perform app.fail('Code and name are required.'); end if;
  if exists (select 1 from public.services where org_id = me.org_id and upper(code) = upper(v_code) and id is distinct from p_id) then
    perform app.fail('Code ' || v_code || ' is already in use.');
  end if;
  if p_id is null then
    insert into public.services (org_id, code, type, name, description, category, price, tax_rate, tax_code, expected_days, active)
    values (me.org_id, v_code, coalesce(p->>'type', 'Service'), v_name, coalesce(p->>'description', ''),
      coalesce(nullif(btrim(p->>'category'), ''), 'General'), (p->>'price')::numeric, (p->>'tax_rate')::numeric,
      coalesce(btrim(p->>'tax_code'), ''), coalesce((p->>'expected_days')::int, 5), coalesce((p->>'active')::boolean, true));
    perform app.audit(me, 'Service creation', v_code, '', v_name);
    return 'added';
  end if;
  select * into v from public.services where id = p_id and org_id = me.org_id for update;
  if v.id is null then perform app.fail('That service no longer exists.'); end if;
  update public.services set code = v_code, type = coalesce(p->>'type', v.type), name = v_name,
    description = coalesce(p->>'description', v.description), category = coalesce(nullif(btrim(p->>'category'), ''), 'General'),
    price = (p->>'price')::numeric, tax_rate = (p->>'tax_rate')::numeric, tax_code = coalesce(btrim(p->>'tax_code'), ''),
    expected_days = coalesce((p->>'expected_days')::int, v.expected_days), active = coalesce((p->>'active')::boolean, v.active), updated_at = now()
  where id = p_id;
  if v.price <> (p->>'price')::numeric then
    perform app.audit(me, 'Service price change', v_code, app.money(v.price, me.org_id), app.money((p->>'price')::numeric, me.org_id));
  else
    perform app.audit(me, 'Service edited', v_code, v.name, v_name);
  end if;
  return 'updated';
end $$;

create function public.save_service(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin');
begin
  perform app.settings(me.org_id);
  perform app.write_service(me, p_id, p);
end $$;

-- All rows or none: a bad row stops the import and names itself.
create function public.import_services(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); r jsonb; i int := 0; v_added int := 0; v_updated int := 0; v_id uuid;
begin
  perform app.settings(me.org_id);
  if jsonb_array_length(p_rows) not between 1 and 2000 then perform app.fail('Import between 1 and 2000 rows at a time.'); end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    i := i + 1;
    select id into v_id from public.services where org_id = me.org_id and upper(code) = upper(btrim(r->>'code'));
    begin
      if app.write_service(me, v_id, r) = 'added' then v_added := v_added + 1; else v_updated := v_updated + 1; end if;
    exception when others then
      perform app.fail('Row ' || i || ' (' || coalesce(r->>'code', 'no code') || '): '
        || case when sqlstate = 'P0001' then sqlerrm else 'check the price, tax rate and days.' end);
    end;
  end loop;
  perform app.audit(me, 'Service import', 'CSV import', '', v_added || ' added, ' || v_updated || ' updated');
  return jsonb_build_object('added', v_added, 'updated', v_updated);
end $$;

create function public.save_scheme(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); v_code text := btrim(coalesce(p->>'code', '')); v_name text := btrim(coalesce(p->>'name', '')); v_id uuid;
begin
  perform app.settings(me.org_id);
  if v_code = '' or v_name = '' then perform app.fail('Code and name are required.'); end if;
  if exists (select 1 from public.schemes where org_id = me.org_id and upper(code) = upper(v_code) and id is distinct from p_id) then
    perform app.fail('Code ' || v_code || ' is already in use.');
  end if;
  if p_id is null then
    insert into public.schemes (org_id, code, name, type) values (me.org_id, v_code, v_name, p->>'type') returning id into v_id;
  else
    select id into v_id from public.schemes where id = p_id and org_id = me.org_id for update;
    if v_id is null then perform app.fail('That scheme no longer exists.'); end if;
  end if;
  update public.schemes set code = v_code, name = v_name, type = p->>'type', description = coalesce(p->>'description', ''),
    eligibility = coalesce(p->>'eligibility', ''), benefit = coalesce(p->>'benefit', ''), documents = coalesce(p->>'documents', ''),
    fee = coalesce((p->>'fee')::numeric, 0), tax_rate = coalesce((p->>'tax_rate')::numeric, 0), link = coalesce(btrim(p->>'link'), ''),
    verified_on = (nullif(p->>'verified_on', ''))::date, updated_at = now()
  where id = v_id;
  perform app.audit(me, case when p_id is null then 'Scheme creation' else 'Scheme edited' end, v_code, '', v_name);
end $$;

create function public.set_scheme_active(p_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := app.me('admin'); v_code text;
begin
  update public.schemes set active = p_active, updated_at = now() where id = p_id and org_id = me.org_id returning code into v_code;
  if v_code is null then perform app.fail('That scheme no longer exists.'); end if;
  perform app.audit(me, 'Scheme status', v_code, case when p_active then 'Inactive' else 'Active' end, case when p_active then 'Active' else 'Inactive' end);
end $$;
