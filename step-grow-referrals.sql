-- DigiSmart Grow — parent referral links (Dec 2026)
-- Run once in Supabase → SQL Editor. Safe to run again.

-- Each family's own referral link code
create table if not exists referral_codes (
  code       text primary key,          -- short code in the link, e.g. r7k2m9xq
  school_id  text not null,
  mobile     text not null,
  name       text,
  child      text,
  thanked    jsonb default '[]',        -- enquiry ids the family was thanked for
  created_at timestamptz default now(),
  unique (school_id, mobile)
);
alter table referral_codes enable row level security;

-- Which family referred an enquiry
alter table admission_enquiries add column if not exists ref_code text;
