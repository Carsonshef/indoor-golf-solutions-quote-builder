-- Run this in Supabase SQL Editor before publishing the site.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('customer', 'operator')),
  created_at timestamptz not null default now()
);

create or replace function public.is_operator()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'operator') $$;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 0,
  status text not null default 'Needs review' check (status in ('Draft','Needs review','Ready for customer','Sent','Accepted','Design ready')),
  customer_name text not null, email text not null, phone text not null default '', location text not null default '',
  timeline text not null default '', notes text not null default '', intake jsonb not null default '{}'::jsonb,
  selected_config_id text, preview_choice text not null default 'none', approval_note text,
  design jsonb not null default '{}'::jsonb
);
create index if not exists projects_updated_at_idx on public.projects (updated_at desc);

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
create policy "operators read profiles" on public.profiles for select using (id = auth.uid() or public.is_operator());
create policy "operator reads projects" on public.projects for select using (public.is_operator());
create policy "customer creates own project" on public.projects for insert with check (owner_id = auth.uid());
create policy "customer updates own project" on public.projects for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "operator updates projects" on public.projects for update using (public.is_operator()) with check (public.is_operator());
create policy "operator deletes projects" on public.projects for delete using (public.is_operator());

insert into storage.buckets (id, name, public) values ('room-images', 'room-images', false) on conflict (id) do nothing;
create policy "customer uploads own room images" on storage.objects for insert to authenticated with check (bucket_id = 'room-images' and (storage.foldername(name))[2] = auth.uid()::text);
create policy "customer reads own room images" on storage.objects for select to authenticated using (bucket_id = 'room-images' and ((storage.foldername(name))[2] = auth.uid()::text or public.is_operator()));

-- After signing in to the operator account once, run this with that user UUID:
-- insert into public.profiles (id, role) values ('OPERATOR_AUTH_USER_UUID', 'operator') on conflict (id) do update set role = 'operator';
