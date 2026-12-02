-- DigiSmart School Website — Admissions page + Gallery page (Dec 2026)
alter table school_sites add column if not exists admissions jsonb;
alter table school_sites add column if not exists show_gallery boolean default true;
