-- DigiSmart Grow — Enquiry follow-up messages + school visit booking (Dec 2026)
-- Run once in Supabase → SQL Editor. Safe to run again.

-- The visit booked by (or for) a family, and which follow-up messages were sent
alter table admission_enquiries add column if not exists visit_at     timestamptz;
alter table admission_enquiries add column if not exists visit_status text;          -- booked · visited · no_show · cancelled
alter table admission_enquiries add column if not exists msgs         jsonb default '[]';  -- [{ k, at, v }]

-- Per-school Grow settings: visit times and message wording
create table if not exists grow_settings (
  school_id  text primary key,
  visit      jsonb,          -- { on, days:[1..6], from:'10:00', to:'12:00', step:30, per_slot:3, ahead:14, closed:['2026-12-25'] }
  templates  jsonb,          -- { thanks:{en,ta}, invite:{en,ta}, … } — only what the school changed
  updated_at timestamptz default now()
);
alter table grow_settings enable row level security;   -- only the server reads / writes it
