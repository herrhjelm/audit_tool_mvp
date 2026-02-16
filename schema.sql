-- Category Audit MVP schema (no auth)
-- Run this in Supabase SQL editor

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create type brand_role as enum ('client', 'competitor');
create type peer_tag as enum ('direct', 'peer', 'attention', 'best_in_class');

create table if not exists brands (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name text not null,
  website_url text,
  role brand_role not null default 'competitor',
  tag peer_tag not null default 'peer',
  created_at timestamptz not null default now()
);

create type source_type as enum ('website', 'social', 'file');

create table if not exists sources (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references brands(id) on delete cascade,
  type source_type not null,
  title text,
  url text,              -- for website/social
  file_path text,        -- for file uploads (storage path)
  include_default boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists brand_facts (
  brand_id uuid primary key references brands(id) on delete cascade,
  what_they_claim text default '',
  proof_signals text default '',
  primary_cta text default '',
  design_signals text default '',
  updated_at timestamptz not null default now()
);

create type run_status as enum ('queued', 'running', 'completed', 'failed');

create table if not exists audit_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  status run_status not null default 'queued',
  progress text not null default 'queued',
  included_source_ids uuid[] not null default '{}',
  error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists audit_outputs (
  run_id uuid primary key references audit_runs(id) on delete cascade,
  output jsonb not null,
  created_at timestamptz not null default now()
);

-- MVP: open policies (no auth). In production, lock this down!
alter table projects enable row level security;
alter table brands enable row level security;
alter table sources enable row level security;
alter table brand_facts enable row level security;
alter table audit_runs enable row level security;
alter table audit_outputs enable row level security;

do $$
begin
  -- Drop if already exists to allow re-run
  execute 'drop policy if exists "open read projects" on projects';
  execute 'drop policy if exists "open write projects" on projects';
  execute 'drop policy if exists "open read brands" on brands';
  execute 'drop policy if exists "open write brands" on brands';
  execute 'drop policy if exists "open read sources" on sources';
  execute 'drop policy if exists "open write sources" on sources';
  execute 'drop policy if exists "open read facts" on brand_facts';
  execute 'drop policy if exists "open write facts" on brand_facts';
  execute 'drop policy if exists "open read runs" on audit_runs';
  execute 'drop policy if exists "open write runs" on audit_runs';
  execute 'drop policy if exists "open read outputs" on audit_outputs';
  execute 'drop policy if exists "open write outputs" on audit_outputs';
exception when others then
  -- ignore
end $$;

create policy "open read projects" on projects for select using (true);
create policy "open write projects" on projects for insert with check (true);
create policy "open write projects update" on projects for update using (true) with check (true);
create policy "open write projects delete" on projects for delete using (true);

create policy "open read brands" on brands for select using (true);
create policy "open write brands" on brands for insert with check (true);
create policy "open write brands update" on brands for update using (true) with check (true);
create policy "open write brands delete" on brands for delete using (true);

create policy "open read sources" on sources for select using (true);
create policy "open write sources" on sources for insert with check (true);
create policy "open write sources update" on sources for update using (true) with check (true);
create policy "open write sources delete" on sources for delete using (true);

create policy "open read facts" on brand_facts for select using (true);
create policy "open write facts" on brand_facts for insert with check (true);
create policy "open write facts update" on brand_facts for update using (true) with check (true);

create policy "open read runs" on audit_runs for select using (true);
create policy "open write runs" on audit_runs for insert with check (true);
create policy "open write runs update" on audit_runs for update using (true) with check (true);

create policy "open read outputs" on audit_outputs for select using (true);
create policy "open write outputs" on audit_outputs for insert with check (true);
create policy "open write outputs update" on audit_outputs for update using (true) with check (true);
