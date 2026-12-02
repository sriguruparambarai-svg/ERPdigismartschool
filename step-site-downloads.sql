-- DigiSmart School Website — Downloads page + school video (Dec 2026)
alter table school_sites add column if not exists downloads jsonb;
alter table school_sites add column if not exists video_url text;
