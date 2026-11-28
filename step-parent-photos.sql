-- DigiSmart ERP — Photos from parents (Nov 2026)
-- Parents add their child's photo in the parent app; the office checks it in I-Card before it is used.
-- Run once in Supabase → SQL Editor. Safe to run again.

create table if not exists parent_photos (
  id          uuid primary key default gen_random_uuid(),
  school_id   text not null,
  student_id  text not null,
  status      text not null default 'pending',     -- pending · approved · rejected · replaced
  path        text not null,                       -- the uploaded photo in the icard-photos bucket
  consent     boolean not null default false,      -- parent agreed the school may use it on posters / its page
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  text,
  note        text
);
create index if not exists parent_photos_school_status_idx on parent_photos (school_id, status);
create index if not exists parent_photos_student_idx on parent_photos (student_id);

-- Only the server (service key) may read or write it
alter table parent_photos enable row level security;
