-- DigiSmart School Website — Tamil / English switch (Dec 2026)
alter table school_sites add column if not exists ta jsonb;                    -- { "English text": "தமிழ்" } for the school's own text
alter table school_sites add column if not exists ta_on boolean default false; -- show the தமிழ் switch on the website
