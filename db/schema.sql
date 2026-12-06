create extension if not exists pgcrypto;

create table if not exists companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  name text not null,
  email text not null,
  password_hash text not null,
  role text not null check (role in ('manager','driver')),
  created_at timestamptz not null default now()
);
create unique index if not exists users_email_lower on users (lower(email));
create index if not exists users_company on users (company_id);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  scenario_id text not null,
  mode text not null,
  lang text not null,
  verdict text not null,
  total int not null,
  ikna int not null,
  evrak int not null,
  mevzuat int not null,
  sure int not null,
  minutes numeric not null,
  turns int not null,
  delay_hours numeric not null,
  feedback jsonb not null default '{}'::jsonb,
  transcript jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists sessions_company_time on sessions (company_id, created_at desc);
create index if not exists sessions_user on sessions (user_id);

create table if not exists company_scenarios (
  id text primary key,
  company_id uuid not null references companies(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists company_scenarios_company on company_scenarios (company_id, updated_at desc);

create table if not exists sim_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  scenario_id text not null,
  mode text not null,
  lang text not null,
  tension int not null default 55,
  delay_hours numeric not null default 0,
  verdict text not null default 'devam',
  turns int not null default 0,
  history jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists sim_runs_user on sim_runs (user_id, started_at desc);

create table if not exists doc_checks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  status text not null check (status in ('ok','warn','fail')),
  doc_count int not null,
  error_count int not null,
  warn_count int not null,
  docs jsonb not null default '[]'::jsonb,
  findings jsonb not null default '[]'::jsonb,
  summary text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists doc_checks_company_time on doc_checks (company_id, created_at desc);
create index if not exists doc_checks_user on doc_checks (user_id);

-- Birincil (a) ve gölge (b, ör. Muse Glimmer) model çıktılarının karşılaştırma kaydı (geliştirici paneli).
create table if not exists model_runs (
  id uuid primary key default gen_random_uuid(),
  task text not null,
  input jsonb not null default '{}'::jsonb,
  a jsonb not null,
  b jsonb not null,
  agreement jsonb,
  verdict text check (verdict in ('a','b','tie')),
  created_at timestamptz not null default now()
);
create index if not exists model_runs_time on model_runs (created_at desc);
