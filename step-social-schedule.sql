-- DigiSmart ERP — Social Media Posts: schedule posts for later (Nov 2026)
-- Run once in Supabase → SQL Editor. Safe to run again.

-- When an approved post should go out by itself, and the finished files to post
-- (logo copies / designs / Reel), made in the browser when the principal pressed Schedule.
alter table social_posts add column if not exists scheduled_at timestamptz;
alter table social_posts add column if not exists sched_plan jsonb;

-- The school's usual posting time — the app suggests this time for each approved post
alter table social_settings add column if not exists post_time text default '19:00';

-- The 15-minute job looks for due posts quickly
create index if not exists social_posts_scheduled_idx on social_posts (scheduled_at) where scheduled_at is not null;
