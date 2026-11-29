-- «Ақылды үкі»: ЖИ шақыруларының санағы мен шектері.
-- Баланың мәтіні мен ЖИ жауабы сақталмайды: тек кім, қай күні, қанша токен.
-- (AI usage for the owl helper. Neither the child's text nor the answer is stored.)

create table public.ai_calls (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  day date not null,
  ok boolean not null default false,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  at timestamptz not null default now()
);

create index ai_calls_student_day_idx on public.ai_calls (student_id, day);
create index ai_calls_class_day_idx on public.ai_calls (class_id, day);
create index ai_calls_day_idx on public.ai_calls (day);

create table public.ai_settings (
  id int primary key default 1 check (id = 1),
  site_daily_limit int not null default 500 check (site_daily_limit >= 0),
  monthly_budget_usd numeric(8, 2) not null default 5 check (monthly_budget_usd >= 0)
);
insert into public.ai_settings (id) values (1);

alter table public.classes
  add column ai_student_limit int not null default 5 check (ai_student_limit between 0 and 5),
  add column ai_class_limit int not null default 150 check (ai_class_limit between 0 and 150);

alter table public.ai_calls enable row level security;
alter table public.ai_settings enable row level security;

revoke all on table public.ai_calls, public.ai_settings from anon, authenticated;
grant select, insert, update, delete on table public.ai_calls, public.ai_settings to service_role;
grant usage, select on all sequences in schema public to service_role;
