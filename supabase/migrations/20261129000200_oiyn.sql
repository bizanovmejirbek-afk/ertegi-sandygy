-- Ойын кестелері: оқу барысы, табылған заттар, сұрақ жауаптары, сөз сандығы, ұпай журналы, белгілер, тесттер.
-- Балалардың аты-жөні мұнда сақталмайды: тек student_id (сынып ішіндегі жол).
-- RLS қосулы, саясат жоқ: кестелерді тек сервер (service_role) оқиды және жазады.

create table public.progress (
  student_id uuid not null references public.students on delete cascade,
  tale_slug text not null,
  started_at timestamptz,
  read_done boolean not null default false,
  read_at timestamptz,
  primary key (student_id, tale_slug)
);

create table public.finds (
  student_id uuid not null references public.students on delete cascade,
  kind text not null check (kind in ('hidden', 'secret')),
  item_id text not null,
  tale_slug text not null,
  at timestamptz not null default now(),
  primary key (student_id, kind, item_id)
);

create table public.quiz_answers (
  student_id uuid not null references public.students on delete cascade,
  item_id text not null,
  tale_slug text not null,
  first_correct boolean not null,
  at timestamptz not null default now(),
  primary key (student_id, item_id)
);

create table public.word_box (
  student_id uuid not null references public.students on delete cascade,
  lemma_id text not null,
  learned boolean not null default false,
  added_at timestamptz not null default now(),
  primary key (student_id, lemma_id)
);

create table public.points_log (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students on delete cascade,
  reason text not null,
  ref text not null,
  amount int not null,
  at timestamptz not null default now(),
  unique (student_id, reason, ref)
);

create table public.badges (
  student_id uuid not null references public.students on delete cascade,
  badge_id text not null,
  earned_at timestamptz not null default now(),
  primary key (student_id, badge_id)
);

create table public.tests (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students on delete cascade,
  kind text not null check (kind in ('pre', 'post')),
  test_version text not null,
  answers jsonb not null,
  score int not null,
  total int not null,
  taken_at timestamptz not null default now(),
  unique (student_id, kind, test_version)
);

alter table public.classes add column post_test_open boolean not null default false;

alter table public.progress enable row level security;
alter table public.finds enable row level security;
alter table public.quiz_answers enable row level security;
alter table public.word_box enable row level security;
alter table public.points_log enable row level security;
alter table public.badges enable row level security;
alter table public.tests enable row level security;

revoke all on table
  public.progress, public.finds, public.quiz_answers, public.word_box,
  public.points_log, public.badges, public.tests
  from anon, authenticated;

grant select, insert, update, delete on table
  public.progress, public.finds, public.quiz_answers, public.word_box,
  public.points_log, public.badges, public.tests
  to service_role;
grant usage, select on all sequences in schema public to service_role;
