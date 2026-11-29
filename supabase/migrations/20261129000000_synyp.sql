-- «Ертегі сандығы»: сынып бөлімі. Серверде баланың аты жоқ: тек сынып пен нөмір.

create table public.teachers (
  id uuid primary key references auth.users on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers on delete cascade,
  code text not null unique,
  name text not null,
  student_count int not null check (student_count between 1 and 40),
  session_version int not null default 1,
  created_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes on delete cascade,
  number int not null check (number between 1 and 40),
  secret_hash text not null,
  created_at timestamptz not null default now(),
  unique (class_id, number)
);

create table public.login_failures (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students on delete cascade,
  at timestamptz not null default now()
);

create index login_failures_student_at_idx on public.login_failures (student_id, at);

-- Барлық кестеде RLS қосулы, ал anon/authenticated үшін саясат (policy) жоқ:
-- жария кілт ештеңе оқи алмайды. Дерекқорға тек сервер secret кілтімен кіреді.
alter table public.teachers enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.login_failures enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
