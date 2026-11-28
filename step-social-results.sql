-- DigiSmart ERP — Social Media Posts: Results tab (Nov 2026)
-- Run once in Supabase → SQL Editor. Safe to run again.

-- Likes, comments and people reached for each posted post (from Facebook / Instagram), and when they were last checked
alter table social_posts add column if not exists stats jsonb;
alter table social_posts add column if not exists stats_at timestamptz;

create index if not exists social_posts_posted_idx on social_posts (school_id, posted_at) where status = 'posted';
