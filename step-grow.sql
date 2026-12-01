-- DigiSmart Grow (Dec 2026) — the school's own marketing agency, a product of its own.
-- Grow is the main product; the ERP is an add-on.
--   schools.has_social = true  → the school has Grow  (the switch keeps its old name)
--   schools.has_erp    = true  → the school also has the ERP add-on
-- Run once in Supabase → SQL Editor. Safe to run again.

-- Every school that exists today uses the ERP, so they keep it.
alter table schools add column if not exists has_erp boolean default true;

-- Website visits per day, for the Grow home page ("Marketing desk")
create table if not exists site_visits (
  school_id text not null,
  day       date not null,
  views     integer not null default 0,
  primary key (school_id, day)
);
alter table site_visits enable row level security;   -- only the server reads / writes it

-- +1 visit (called by the server when a parent opens the school website)
create or replace function bump_site_visit(sid text, d date)
returns void language sql security definer set search_path = public as $$
  insert into site_visits (school_id, day, views) values (sid, d, 1)
  on conflict (school_id, day) do update set views = site_visits.views + 1;
$$;
revoke all on function bump_site_visit(text, date) from public, anon, authenticated;
