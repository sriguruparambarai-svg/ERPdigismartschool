-- DigiSmart Grow — Careers: "Join our team" page + job applications (Dec 2026)
-- Vacancies live in school_sites.careers; applications in job_applications; résumés in a PRIVATE storage folder.
alter table school_sites add column if not exists careers jsonb;

create table if not exists job_applications (
  id uuid primary key default gen_random_uuid(),
  school_id text not null,
  opening text,
  name text not null,
  mobile text not null,
  email text,
  qualification text,
  experience text,
  subjects text,
  message text,
  resume_path text,
  status text not null default 'new',          -- new · shortlisted · interview · selected · rejected
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index if not exists job_applications_school on job_applications (school_id, created_at desc);
alter table job_applications enable row level security;      -- no public policies: only the server reads and writes

-- Résumés: private (never public links), PDF / Word / photo, up to 5 MB each
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-resumes', 'job-resumes', false, 5242880,
        array['application/pdf', 'image/jpeg', 'image/png',
              'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;
