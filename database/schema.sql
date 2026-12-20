-- Initial prototype store. Only server service-role may read/write.
-- Never add anon/authenticated policies to this table.
create table if not exists public.fundraising_state (
  id integer primary key check (id = 1),
  version integer not null default 0,
  payload jsonb not null
);
alter table public.fundraising_state enable row level security;
revoke all on table public.fundraising_state from anon, authenticated;
grant select, insert, update on table public.fundraising_state to service_role;
