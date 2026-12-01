-- DigiSmart Grow — print designs (Dec 2026): enquiries from each printed piece are counted separately.
-- Run once in Supabase → SQL Editor. Safe to run again.
-- Removes any old rule that limits the enquiry "source" list, then adds the full list.
do $$
declare c record;
begin
  for c in select con.conname from pg_constraint con
           join pg_class rel on rel.oid = con.conrelid
           where rel.relname = 'admission_enquiries' and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%source%'
  loop
    execute 'alter table admission_enquiries drop constraint ' || quote_ident(c.conname);
  end loop;
end $$;
alter table admission_enquiries add constraint admission_enquiries_source_check check (source in
  ('instagram','facebook','whatsapp','website','meta_ad','walk_in','phone','referral','other','google',
   'pamphlet','flex','prospectus','standee'));
