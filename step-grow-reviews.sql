-- DigiSmart Grow — Google reviews + parent testimonials (Dec 2026)
-- Run once in Supabase → SQL Editor. Safe to run again.

-- The school's "Ask for reviews" link from its Google Business Profile
alter table grow_settings add column if not exists review_link text;

-- Words from parents; shown on the website / as posters only after the school approves
create table if not exists testimonials (
  id          uuid primary key default gen_random_uuid(),
  school_id   text not null,
  parent_name text not null,
  child_class text,
  body        text not null,
  mobile      text,
  consent     boolean not null default false,
  status      text not null default 'pending',     -- pending · approved · hidden
  created_at  timestamptz default now(),
  approved_at timestamptz
);
create index if not exists testimonials_school on testimonials (school_id, status, created_at desc);
alter table testimonials enable row level security;

-- Who was asked for a review, so no family is asked twice within 6 months
create table if not exists review_asks (
  school_id text not null,
  mobile    text not null,
  asked_at  timestamptz not null default now(),
  primary key (school_id, mobile)
);
alter table review_asks enable row level security;
