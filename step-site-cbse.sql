-- DigiSmart School Website — CBSE Mandatory Public Disclosure (Dec 2026)
-- One column holds the whole Appendix IX form (switch, details, document links, results, staff, infrastructure).
alter table school_sites add column if not exists cbse jsonb;

-- The disclosure documents are PDFs. If the "social-posts" storage folder only allows certain file types, allow PDFs too.
-- (Does nothing when the folder allows every type.)
update storage.buckets
   set allowed_mime_types = array_append(allowed_mime_types, 'application/pdf')
 where id = 'social-posts'
   and allowed_mime_types is not null
   and not ('application/pdf' = any(allowed_mime_types));
