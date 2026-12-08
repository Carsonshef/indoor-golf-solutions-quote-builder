-- Run this in each Supabase project's SQL Editor before publishing the site.
-- This migration is safe for the earlier single-operator schema.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer', email text, display_name text,
  active boolean not null default true, created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists active boolean not null default true;
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('customer', 'owner', 'operator'));

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'owner' and active) $$;
create or replace function public.is_operator()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role in ('owner', 'operator') and active) $$;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  assigned_operator_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), revision integer not null default 0,
  status text not null default 'Needs review' check (status in ('Draft','Needs review','Ready for customer','Sent','Accepted','Design ready')),
  customer_name text not null, email text not null, phone text not null default '', location text not null default '',
  timeline text not null default '', notes text not null default '', intake jsonb not null default '{}'::jsonb,
  selected_config_id text, preview_choice text not null default 'none', approval_note text, design jsonb not null default '{}'::jsonb
);
alter table public.projects add column if not exists assigned_operator_id uuid references public.profiles(id) on delete set null;
create index if not exists projects_updated_at_idx on public.projects (updated_at desc);
create index if not exists projects_assigned_operator_idx on public.projects (assigned_operator_id, updated_at desc);
alter table public.projects add column if not exists public_submission_id uuid;
create unique index if not exists projects_public_submission_id_idx on public.projects (public_submission_id) where public_submission_id is not null;

create table if not exists public.questionnaire_invites (
  id uuid primary key default gen_random_uuid(), token uuid not null unique default gen_random_uuid(),
  operator_id uuid not null references public.profiles(id) on delete cascade, customer_name text not null default '', customer_email text not null,
  created_at timestamptz not null default now(), expires_at timestamptz not null default now() + interval '30 days', completed_at timestamptz
);
create index if not exists questionnaire_invites_operator_idx on public.questionnaire_invites (operator_id, created_at desc);

-- The customer function locks one invite, creates one assigned project, then marks
-- the invite complete in the same transaction. A failed insert rolls all of it back,
-- so the customer can safely retry; concurrent requests can create at most one project.
create or replace function public.submit_questionnaire_invite(
  p_token uuid, p_customer_name text, p_email text, p_phone text, p_location text,
  p_timeline text, p_notes text, p_intake jsonb, p_design jsonb
) returns public.projects
language plpgsql security definer set search_path = public
as $$
declare
  v_invite public.questionnaire_invites%rowtype;
  v_project public.projects%rowtype;
  v_email text := lower(trim(p_email));
begin
  select * into v_invite from public.questionnaire_invites where token = p_token for update;
  if not found then raise exception 'This questionnaire link is invalid.'; end if;
  if v_invite.completed_at is not null then raise exception 'This questionnaire link was already used. Please request a new private link.'; end if;
  if v_invite.expires_at <= now() then raise exception 'This questionnaire link has expired. Please request a new private link.'; end if;
  if lower(v_invite.customer_email) <> v_email then raise exception 'Please use the email address that received this questionnaire.'; end if;
  if not exists (select 1 from public.profiles where id = v_invite.operator_id and active and role in ('owner','operator')) then raise exception 'This questionnaire link is no longer assigned to an active representative. Please request a new private link.'; end if;
  insert into public.projects (owner_id,assigned_operator_id,customer_name,email,phone,location,timeline,notes,intake,design,status)
  values (v_invite.operator_id,v_invite.operator_id,trim(p_customer_name),v_email,coalesce(p_phone,''),coalesce(p_location,''),coalesce(p_timeline,''),coalesce(p_notes,''),coalesce(p_intake,'{}'::jsonb),coalesce(p_design,'{}'::jsonb),'Needs review')
  returning * into v_project;
  update public.questionnaire_invites set completed_at = now() where id = v_invite.id;
  return v_project;
end;
$$;
revoke all on function public.submit_questionnaire_invite(uuid,text,text,text,text,text,text,jsonb,jsonb) from public;

-- Public form writes only through the Edge Function's service role. A browser-supplied
-- submission id makes retries idempotent; the rate key is a one-way hash of the request IP.
create table if not exists public.questionnaire_rate_limits (
  rate_key text primary key, window_started timestamptz not null default now(), attempts integer not null default 0
);
alter table public.questionnaire_rate_limits enable row level security;
revoke all on public.questionnaire_rate_limits from anon, authenticated;

create or replace function public.submit_public_questionnaire(
  p_submission_id uuid, p_rate_key text, p_customer_name text, p_email text, p_phone text, p_location text,
  p_timeline text, p_notes text, p_intake jsonb, p_design jsonb
) returns public.projects
language plpgsql security definer set search_path = public
as $$
declare
  v_project public.projects%rowtype;
  v_operator_id uuid;
  v_owner_count integer;
  v_window timestamptz;
  v_attempts integer;
begin
  select * into v_project from public.projects where public_submission_id = p_submission_id;
  if found then return v_project; end if;

  insert into public.questionnaire_rate_limits(rate_key,window_started,attempts) values (p_rate_key,now(),1)
  on conflict (rate_key) do update set
    window_started = case when public.questionnaire_rate_limits.window_started < now() - interval '10 minutes' then now() else public.questionnaire_rate_limits.window_started end,
    attempts = case when public.questionnaire_rate_limits.window_started < now() - interval '10 minutes' then 1 else public.questionnaire_rate_limits.attempts + 1 end
  returning window_started,attempts into v_window,v_attempts;
  if v_attempts > 5 then raise exception 'Too many submissions from this connection. Please wait a few minutes and try again.'; end if;

  select nullif(value,'')::uuid into v_operator_id from public.app_settings where key = 'INTAKE_OPERATOR_ID';
  if v_operator_id is not null and not exists (select 1 from public.profiles where id=v_operator_id and active and role in ('owner','operator')) then
    raise exception 'The configured intake operator is not active. Ask the owner to update Settings.';
  end if;
  if v_operator_id is null then
    select count(*),(array_agg(id))[1] into v_owner_count,v_operator_id from public.profiles where active and role='owner';
    if v_owner_count <> 1 then raise exception 'No intake operator is configured. Ask the owner to select one in Settings.'; end if;
  end if;

  begin
    insert into public.projects (owner_id,assigned_operator_id,public_submission_id,customer_name,email,phone,location,timeline,notes,intake,design,status)
    values (v_operator_id,v_operator_id,p_submission_id,trim(p_customer_name),lower(trim(p_email)),coalesce(p_phone,''),coalesce(p_location,''),coalesce(p_timeline,''),coalesce(p_notes,''),coalesce(p_intake,'{}'::jsonb),coalesce(p_design,'{}'::jsonb),'Needs review')
    returning * into v_project;
  exception when unique_violation then
    select * into v_project from public.projects where public_submission_id = p_submission_id;
  end;
  return v_project;
end;
$$;
revoke all on function public.submit_public_questionnaire(uuid,text,text,text,text,text,text,text,jsonb,jsonb) from public;
grant execute on function public.submit_public_questionnaire(uuid,text,text,text,text,text,text,text,jsonb,jsonb) to service_role;

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.questionnaire_invites enable row level security;
drop policy if exists "operators read profiles" on public.profiles;
drop policy if exists "team reads profiles" on public.profiles;
create policy "team reads profiles" on public.profiles for select using (id = auth.uid() or public.is_owner());
drop policy if exists "owner updates profiles" on public.profiles;
create policy "owner updates profiles" on public.profiles for update using (public.is_owner()) with check (public.is_owner());
drop policy if exists "operator reads projects" on public.projects;
drop policy if exists "operator updates projects" on public.projects;
drop policy if exists "operator deletes projects" on public.projects;
drop policy if exists "team reads assigned projects" on public.projects;
create policy "team reads assigned projects" on public.projects for select using (public.is_owner() or assigned_operator_id = auth.uid());
drop policy if exists "team updates assigned projects" on public.projects;
create policy "team updates assigned projects" on public.projects for update using (public.is_owner() or assigned_operator_id = auth.uid()) with check (public.is_owner() or assigned_operator_id = auth.uid());
drop policy if exists "team deletes assigned projects" on public.projects;
create policy "team deletes assigned projects" on public.projects for delete using (public.is_owner() or assigned_operator_id = auth.uid());
drop policy if exists "customer creates own project" on public.projects;
drop policy if exists "customer updates own project" on public.projects;
drop policy if exists "team reads own questionnaires" on public.questionnaire_invites;
create policy "team reads own questionnaires" on public.questionnaire_invites for select using (public.is_owner() or operator_id = auth.uid());

insert into storage.buckets (id, name, public) values ('room-images', 'room-images', false) on conflict (id) do nothing;
drop policy if exists "customer uploads own room images" on storage.objects;
create policy "customer uploads own room images" on storage.objects for insert to authenticated with check (bucket_id = 'room-images' and (storage.foldername(name))[2] = auth.uid()::text);
drop policy if exists "customer reads own room images" on storage.objects;
create policy "customer reads own room images" on storage.objects for select to authenticated using (
  bucket_id = 'room-images' and (
    (storage.foldername(name))[2] = auth.uid()::text
    or public.is_owner()
    or exists (select 1 from public.projects p where p.assigned_operator_id = auth.uid() and (p.design->>'roomSourcePath' = name or p.design->>'roomConceptPath' = name))
  )
);

-- Private key storage for the Settings screen. No policies exist, so browsers can never read it;
-- only Edge Functions (service role) can.
create table if not exists public.app_settings (key text primary key, value text not null, updated_at timestamptz not null default now());
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;

-- Operator self sign-up: every new (non-anonymous) account gets a powerless 'customer' profile.
-- The owner promotes it to operator from the Team screen.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$ begin
  if coalesce(new.is_anonymous, false) = false and new.email is not null then
    insert into public.profiles (id, role, email, active) values (new.id, 'customer', lower(new.email), true) on conflict (id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
insert into public.profiles (id, role, email, active)
  select id, 'customer', lower(email), true from auth.users where email is not null and coalesce(is_anonymous, false) = false
  on conflict (id) do nothing;

-- Bootstrap exactly one OWNER after they sign in once. Replace the UUID and email.
-- That owner can then invite as many operators as needed from the Team screen.
-- insert into public.profiles (id, role, email, display_name, active)
-- values ('OWNER_AUTH_USER_UUID', 'owner', 'owner@yourcompany.com', 'Business owner', true)
-- on conflict (id) do update set role = 'owner', email = excluded.email, display_name = excluded.display_name, active = true;
