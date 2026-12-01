-- DigiSmart ERP — 🌐 School Website, part 2 (Dec 2026): principal's message, vision & mission,
-- facilities, achievements, and switches for notices / toppers / parent login.
-- Run once in Supabase → SQL Editor (after step-school-website.sql). Safe to run again.
alter table school_sites add column if not exists principal_name  text;
alter table school_sites add column if not exists principal_role  text;
alter table school_sites add column if not exists principal_msg   text;
alter table school_sites add column if not exists principal_photo text;
alter table school_sites add column if not exists vision          text;
alter table school_sites add column if not exists mission         text;
alter table school_sites add column if not exists facilities      jsonb default '[]';   -- [{title, text, photo}]
alter table school_sites add column if not exists achievements    jsonb default '[]';   -- [{title, date, text, photo}]
alter table school_sites add column if not exists show_notices    boolean default true;
alter table school_sites add column if not exists show_toppers    boolean default true;
alter table school_sites add column if not exists show_parent     boolean default true;
