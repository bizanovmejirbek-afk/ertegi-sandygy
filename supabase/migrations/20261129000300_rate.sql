-- Кіру сұраулардың жиілігін шектеу (rate limit): әр IP үшін бір жол — бір сұрау.
-- Ескі жолдар жиналып қалады: limited() тек уақыт терезесін санайды, тазалау жұмысы әзірге жоқ.

create table public.rate_limits (
  id bigint generated always as identity primary key,
  key text not null,
  at timestamptz not null default now()
);

create index rate_limits_key_at_idx on public.rate_limits (key, at);

alter table public.rate_limits enable row level security;

grant select, insert, update, delete on table public.rate_limits to service_role;
grant usage, select on all sequences in schema public to service_role;
