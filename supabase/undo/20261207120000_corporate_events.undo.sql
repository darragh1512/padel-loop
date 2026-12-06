-- UNDO for 20261207120000_corporate_events.sql
-- Takes away corporate social nights.
--
-- WHAT HAPPENS
--   Every corporate night becomes a normal one: its company name and logo
--   link are deleted. The logo upload rules go, and the "event-logos" bucket
--   is made private so the logos stop showing.
--
-- ONE STEP BY HAND: Supabase doesn't let SQL delete a storage bucket or its
--   files. To remove the logos completely, go to Dashboard → Storage →
--   event-logos, empty it, then delete the bucket.
--
-- Safe to run twice.

drop policy if exists "Organisers upload event logos" on storage.objects;
drop policy if exists "Organisers change their event logos" on storage.objects;
drop policy if exists "Organisers delete their event logos" on storage.objects;
update storage.buckets set public = false where id = 'event-logos';

alter table public.events drop constraint if exists events_company_logo_path;
alter table public.events drop constraint if exists events_company;
alter table public.events drop column if exists company_logo_path;
alter table public.events drop column if exists company_name;
alter table public.events drop column if exists is_corporate;
