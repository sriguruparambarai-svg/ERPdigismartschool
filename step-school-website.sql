-- DigiSmart ERP — 🌐 School Website (Nov 2026)
-- Each school gets a one-page website built from its ERP data.
-- Run once in Supabase → SQL Editor. Safe to run again.

create table if not exists school_sites (
  school_id   text primary key,
  published   boolean default false,
  slug        text unique,          -- free address: erp.digismartschool.com/school/<slug>
  domain      text unique,          -- the school's own name, e.g. arkglobalschool.in (no www)
  tagline     text,
  about_en    text,
  about_ta    text,
  highlights  jsonb default '[]',   -- short points: "CBSE curriculum", "Smart classrooms" …
  board       text,
  classes     text,
  established text,
  address     text,
  phone       text,
  whatsapp    text,
  email       text,
  timings     text,
  map_url     text,
  photos      jsonb default '[]',   -- chosen photos (kept in the site's own folder, never auto-deleted)
  show_posts  boolean default true, -- show the latest Facebook / Instagram posts
  updated_at  timestamptz default now()
);
-- Only the server (service key) reads or writes this table
alter table school_sites enable row level security;
