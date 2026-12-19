-- Run the complete script in the Supabase SQL Editor; it is safe to rerun.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  currency text not null default 'USD'
    check (currency in ('USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR', 'JPY')),
  tax_rate numeric(5, 4) not null default 0.3000
    check (tax_rate >= 0 and tax_rate <= 1),
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists onboarding_completed_at timestamptz;

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 80),
  amount numeric(14, 2) not null check (amount > 0),
  type text not null check (type in ('income', 'expense')),
  category text not null check (char_length(category) between 1 and 80),
  date date not null,
  deductible boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists transactions_owner_date_idx
  on public.transactions (user_id, date desc, created_at desc);

alter table public.profiles enable row level security;
alter table public.transactions enable row level security;
revoke all on public.profiles, public.transactions from anon, public;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "Users can read their own transactions" on public.transactions;
create policy "Users can read their own transactions"
  on public.transactions for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own transactions" on public.transactions;
create policy "Users can create their own transactions"
  on public.transactions for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own transactions" on public.transactions;
create policy "Users can update their own transactions"
  on public.transactions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own transactions" on public.transactions;
create policy "Users can delete their own transactions"
  on public.transactions for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;

alter table public.transactions
  add column if not exists is_demo boolean not null default false;

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  company text not null default '',
  email text not null default '',
  phone text not null default '',
  notes text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  client_name text not null default '',
  description text not null default '',
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'completed')),
  due_date date,
  budget numeric(14, 2) not null default 0 check (budget >= 0),
  progress integer not null default 0 check (progress between 0 and 100),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  invoice_number text not null check (char_length(invoice_number) between 1 and 32),
  client_name text not null check (char_length(client_name) between 1 and 120),
  description text not null check (char_length(description) between 1 and 240),
  amount numeric(14, 2) not null check (amount > 0),
  status text not null default 'draft' check (status in ('draft', 'sent', 'paid', 'overdue', 'cancelled')),
  issue_date date not null default current_date,
  due_date date not null,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, invoice_number)
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '',
  current_amount numeric(14, 2) not null default 0 check (current_amount >= 0),
  target_amount numeric(14, 2) not null check (target_amount > 0),
  target_date date,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.transactions
  add column if not exists receipt_path text,
  add column if not exists receipt_name text;

create table if not exists public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 80),
  amount numeric(14, 2) not null check (amount > 0),
  type text not null check (type in ('income', 'expense')),
  category text not null check (char_length(category) between 1 and 80),
  deductible boolean not null default false,
  frequency text not null check (frequency in ('weekly', 'monthly', 'yearly')),
  next_date date not null,
  end_date date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  note text not null default '' check (char_length(note) <= 240),
  contributed_on date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.tax_checklist (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tax_year integer not null check (tax_year between 2000 and 2200),
  item_key text not null check (char_length(item_key) between 1 and 60),
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, tax_year, item_key)
);

create table if not exists public.tax_reserve_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0),
  note text not null default '' check (char_length(note) <= 240),
  contributed_on date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists clients_owner_idx on public.clients (user_id, created_at desc);
create index if not exists projects_owner_idx on public.projects (user_id, created_at desc);
create index if not exists invoices_owner_due_idx on public.invoices (user_id, due_date desc);
create index if not exists goals_owner_idx on public.goals (user_id, created_at desc);
create index if not exists recurring_transactions_due_idx on public.recurring_transactions (user_id, active, next_date);
create index if not exists goal_contributions_goal_idx on public.goal_contributions (user_id, goal_id, contributed_on desc);
create index if not exists tax_reserve_contributions_owner_idx on public.tax_reserve_contributions (user_id, contributed_on desc);

alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.invoices enable row level security;
alter table public.goals enable row level security;
alter table public.recurring_transactions enable row level security;
alter table public.goal_contributions enable row level security;
alter table public.tax_checklist enable row level security;
alter table public.tax_reserve_contributions enable row level security;
revoke all on public.clients, public.projects, public.invoices, public.goals from anon, public;
grant select, insert, update, delete on public.clients, public.projects, public.invoices, public.goals to authenticated;
revoke all on public.recurring_transactions, public.goal_contributions, public.tax_checklist, public.tax_reserve_contributions from anon, public;
grant select, insert, update, delete on public.recurring_transactions, public.tax_checklist to authenticated;
grant select, insert on public.goal_contributions to authenticated;
grant select, insert, delete on public.tax_reserve_contributions to authenticated;

drop policy if exists "Users can manage their own recurring transactions" on public.recurring_transactions;
create policy "Users can manage their own recurring transactions"
  on public.recurring_transactions for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can read their own goal contributions" on public.goal_contributions;
create policy "Users can read their own goal contributions"
  on public.goal_contributions for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can add their own goal contributions" on public.goal_contributions;
create policy "Users can add their own goal contributions"
  on public.goal_contributions for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.goals
      where goals.id = goal_contributions.goal_id
        and goals.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can manage their own tax checklist" on public.tax_checklist;
create policy "Users can manage their own tax checklist"
  on public.tax_checklist for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can manage their own tax reserve contributions" on public.tax_reserve_contributions;
create policy "Users can manage their own tax reserve contributions"
  on public.tax_reserve_contributions for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gigledger-receipts', 'gigledger-receipts', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can read their own receipts" on storage.objects;
create policy "Users can read their own receipts"
  on storage.objects for select to authenticated
  using (bucket_id = 'gigledger-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users can upload their own receipts" on storage.objects;
create policy "Users can upload their own receipts"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'gigledger-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users can replace their own receipts" on storage.objects;
create policy "Users can replace their own receipts"
  on storage.objects for update to authenticated
  using (bucket_id = 'gigledger-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'gigledger-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users can delete their own receipts" on storage.objects;
create policy "Users can delete their own receipts"
  on storage.objects for delete to authenticated
  using (bucket_id = 'gigledger-receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

create or replace function public.generate_due_recurring_transactions()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  schedule record;
  occurrence_date date;
  generated_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Sign in before generating scheduled transactions.';
  end if;

  for schedule in
    select * from public.recurring_transactions
    where user_id = auth.uid() and active and next_date <= current_date
    order by next_date
    for update
  loop
    occurrence_date := schedule.next_date;
    while occurrence_date <= current_date
      and (schedule.end_date is null or occurrence_date <= schedule.end_date)
      and generated_count < 120
    loop
      insert into public.transactions (user_id, description, amount, type, category, date, deductible)
      values (
        schedule.user_id, schedule.description, schedule.amount, schedule.type,
        schedule.category, occurrence_date, schedule.deductible
      );
      generated_count := generated_count + 1;
      occurrence_date := case schedule.frequency
        when 'weekly' then occurrence_date + 7
        when 'monthly' then (occurrence_date + interval '1 month')::date
        when 'yearly' then (occurrence_date + interval '1 year')::date
      end;
    end loop;

    update public.recurring_transactions
    set next_date = occurrence_date,
        active = (end_date is null or occurrence_date <= end_date)
    where id = schedule.id and user_id = schedule.user_id;
  end loop;

  return generated_count;
end;
$$;

create or replace function public.add_goal_contribution(
  p_goal_id uuid,
  p_amount numeric,
  p_note text default '',
  p_contributed_on date default current_date
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  contribution_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in before adding a savings contribution.';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Contribution amount must be greater than zero.';
  end if;
  if p_contributed_on is null or p_contributed_on > current_date then
    raise exception 'Contribution date cannot be in the future.';
  end if;
  if char_length(coalesce(p_note, '')) > 240 then
    raise exception 'Contribution note must be 240 characters or fewer.';
  end if;

  update public.goals
  set current_amount = current_amount + p_amount
  where id = p_goal_id and user_id = auth.uid();
  if not found then
    raise exception 'Savings goal not found for this account.';
  end if;

  insert into public.goal_contributions (user_id, goal_id, amount, note, contributed_on)
  values (auth.uid(), p_goal_id, p_amount, coalesce(p_note, ''), p_contributed_on)
  returning id into contribution_id;
  return contribution_id;
end;
$$;

drop policy if exists "Users can manage their own clients" on public.clients;
create policy "Users can manage their own clients"
  on public.clients for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can manage their own projects" on public.projects;
create policy "Users can manage their own projects"
  on public.projects for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can manage their own invoices" on public.invoices;
create policy "Users can manage their own invoices"
  on public.invoices for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can manage their own goals" on public.goals;
create policy "Users can manage their own goals"
  on public.goals for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.seed_showcase_data()
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise exception 'Sign in before loading showcase data.';
  end if;
  if lower(coalesce(auth.jwt() ->> 'email', '')) <> '93.6pranshukumar@gmail.com' then
    raise exception 'Showcase data is available only to the designated account.';
  end if;
  if exists (select 1 from public.transactions where user_id = owner_id and is_demo)
    or exists (select 1 from public.clients where user_id = owner_id and is_demo)
    or exists (select 1 from public.projects where user_id = owner_id and is_demo)
    or exists (select 1 from public.invoices where user_id = owner_id and is_demo)
    or exists (select 1 from public.goals where user_id = owner_id and is_demo) then
    return false;
  end if;

  insert into public.transactions (user_id, description, amount, type, category, date, deductible, is_demo)
  select owner_id,
    case when n % 4 = 0
      then 'Demo: ' || (array['Software subscription', 'Coworking space', 'Business supplies', 'Travel expense', 'Phone and internet', 'Professional education'])[((n / 4 - 1) % 6) + 1]
      else 'Demo: ' || (array['Client milestone payment', 'Brand identity work', 'Consulting session'])[((n % 4 - 1) % 3) + 1]
    end || ' ' || lpad(n::text, 2, '0'),
    case when n % 4 = 0 then 75 + (n / 4) * 47.5 else 650 + n * 82.5 end,
    case when n % 4 = 0 then 'expense' else 'income' end,
    case when n % 4 = 0
      then (array['Software', 'Workspace', 'Supplies', 'Travel', 'Utilities', 'Education'])[((n / 4 - 1) % 6) + 1]
      else (array['Client work', 'Consulting', 'Other income'])[((n % 4 - 1) % 3) + 1]
    end,
    date_trunc('year', current_date)::date
      + ((n - 1) * (current_date - date_trunc('year', current_date)::date) / 47),
    n % 4 = 0 and (n / 4) % 4 <> 0,
    true
  from generate_series(1, 48) as series(n);

  insert into public.clients (user_id, name, company, email, phone, notes, is_demo)
  select owner_id,
    'Demo Client ' || lpad(n::text, 2, '0'),
    (array['Juniper Creative', 'Northstar Studio', 'Morrow Goods', 'Acme Studio', 'Fieldwork Co.', 'Brightside Labs'])[((n - 1) % 6) + 1],
    'showcase-' || lpad(n::text, 2, '0') || '@example.com',
    '+1 555 010 ' || lpad((1000 + n)::text, 4, '0'),
    'Fictional showcase contact - no real client data.',
    true
  from generate_series(1, 12) as series(n);

  insert into public.projects (user_id, title, client_name, description, status, due_date, budget, progress, is_demo)
  select owner_id,
    'Demo: ' || (array['Brand refresh', 'Website redesign', 'Growth strategy', 'Campaign launch', 'Product photos', 'Content system'])[((n - 1) % 6) + 1] || ' ' || lpad(n::text, 2, '0'),
    'Demo Client ' || lpad((((n - 1) % 12) + 1)::text, 2, '0'),
    'Fictional project for product walkthroughs.',
    case n % 3 when 0 then 'completed' when 1 then 'in_progress' else 'planned' end,
    current_date + (n - 6) * 7,
    900 + n * 275,
    case n % 3 when 0 then 100 when 1 then 20 + (n * 7 % 60) else 0 end,
    true
  from generate_series(1, 18) as series(n);

  insert into public.invoices (user_id, invoice_number, client_name, description, amount, status, issue_date, due_date, is_demo)
  select owner_id,
    'DEMO-' || left(replace(owner_id::text, '-', ''), 8) || '-' || lpad(n::text, 3, '0'),
    'Demo Client ' || lpad((((n - 1) % 12) + 1)::text, 2, '0'),
    (array['Project milestone', 'Design services', 'Strategy workshop', 'Campaign deposit'])[((n - 1) % 4) + 1],
    425 + n * 150,
    case n % 5 when 0 then 'paid' when 1 then 'sent' when 2 then 'overdue' when 3 then 'draft' else 'cancelled' end,
    current_date - n * 5,
    current_date + (n % 25) - 10,
    true
  from generate_series(1, 24) as series(n);

  insert into public.goals (user_id, name, description, current_amount, target_amount, target_date, is_demo)
  select owner_id,
    'Demo: ' || (array['Tax reserve', 'New laptop', 'Studio refresh', 'A week offline', 'Emergency fund', 'Education budget', 'Retirement savings', 'Camera kit'])[n],
    'Fictional savings goal for product walkthroughs.',
    250 + n * 175,
    2500 + n * 900,
    current_date + n * 30,
    true
  from generate_series(1, 8) as series(n);

  return true;
end;
$$;

create or replace function public.remove_showcase_data()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  removed_count integer := 0;
  affected integer;
begin
  if owner_id is null then
    raise exception 'Sign in before removing showcase data.';
  end if;
  if lower(coalesce(auth.jwt() ->> 'email', '')) <> '93.6pranshukumar@gmail.com' then
    raise exception 'Showcase data is available only to the designated account.';
  end if;
  delete from public.transactions where user_id = owner_id and is_demo;
  get diagnostics affected = row_count;
  removed_count := removed_count + affected;
  delete from public.invoices where user_id = owner_id and is_demo;
  get diagnostics affected = row_count;
  removed_count := removed_count + affected;
  delete from public.projects where user_id = owner_id and is_demo;
  get diagnostics affected = row_count;
  removed_count := removed_count + affected;
  delete from public.clients where user_id = owner_id and is_demo;
  get diagnostics affected = row_count;
  removed_count := removed_count + affected;
  delete from public.goals where user_id = owner_id and is_demo;
  get diagnostics affected = row_count;
  removed_count := removed_count + affected;
  return removed_count;
end;
$$;

revoke all on function public.seed_showcase_data() from public, anon;
revoke all on function public.remove_showcase_data() from public, anon;
grant execute on function public.seed_showcase_data() to authenticated;
grant execute on function public.remove_showcase_data() to authenticated;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, terms_accepted_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case
      when new.raw_user_meta_data ->> 'accepted_terms' = 'true' then now()
      else null
    end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists create_profile_after_signup on auth.users;
create trigger create_profile_after_signup
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

insert into public.profiles (id, full_name, terms_accepted_at)
select
  users.id,
  coalesce(users.raw_user_meta_data ->> 'full_name', users.raw_user_meta_data ->> 'name', ''),
  case
    when users.raw_user_meta_data ->> 'accepted_terms' = 'true' then now()
    else null
  end
from auth.users as users
on conflict (id) do nothing;

revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;
