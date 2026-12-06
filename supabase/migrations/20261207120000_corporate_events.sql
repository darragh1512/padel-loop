-- ════════════════════════════════════════════════════════════════════════════
-- Corporate social nights: the company's name and logo
-- Written 7 December 2026. NOT APPLIED. Apply by hand in the SQL editor, after
-- a backup, following PROGRESS.md.
--
-- WHAT IT DOES
--   A social night can be marked as a corporate event, with the company's
--   name and, if they like, its logo. The results card, the night's page and
--   the picture shown when the link is shared then say
--   "<Company> Team Social, powered by Padel Loop".
--
--   A. Safety check: stops, changing nothing, if the database isn't the shape
--      this was written for.
--   B. events.is_corporate, company_name (1 to 60 characters, needed when
--      corporate) and company_logo_path (the logo's place in storage, which
--      must be in the organiser's own folder).
--   C. A storage bucket for logos, "event-logos", with the same limits as
--      profile photos: images only (PNG, JPEG or WebP; logos need sharp
--      edges and see-through backgrounds, so no phone-photo formats), up to
--      5 MB. Logos are public, like the results card they appear on. Each
--      organiser can only upload into, change or delete their own folder.
--
-- WHAT IT DOESN'T DO
--   Changes no existing row: every existing night stays a normal one.
--
-- RUN ORDER: after 20261207110000_league_ladder_removals.sql (it checks, and
-- stops if not). Idempotent: safe to run again from the top.
-- ════════════════════════════════════════════════════════════════════════════


-- ── A. Safety check ─────────────────────────────────────────────────────────
do $check$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'league_fixtures' and column_name = 'status') then
    raise exception 'STOPPED, nothing changed: run 20261207110000_league_ladder_removals.sql first. Send this message to Claude.';
  end if;
  if to_regclass('public.events') is null then
    raise exception 'STOPPED, nothing changed: run 20261206120000_social_events.sql first. Send this message to Claude.';
  end if;
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise exception 'STOPPED, nothing changed: Supabase storage is missing. Send this message to Claude.';
  end if;
end;
$check$;


-- ── B. The company on an event ──────────────────────────────────────────────
alter table public.events add column if not exists is_corporate boolean not null default false;
alter table public.events add column if not exists company_name text;
alter table public.events add column if not exists company_logo_path text;

do $constraints$
begin
  if not exists (select 1 from pg_constraint where conname = 'events_company') then
    alter table public.events add constraint events_company check (
      (not is_corporate and company_name is null and company_logo_path is null)
      or (is_corporate and company_name is not null and char_length(btrim(company_name)) between 1 and 60));
  end if;
  -- The logo lives in the organiser's own folder: "<organiser id>/<file>".
  if not exists (select 1 from pg_constraint where conname = 'events_company_logo_path') then
    alter table public.events add constraint events_company_logo_path check (
      company_logo_path is null
      or (split_part(company_logo_path, '/', 1) = organiser_id::text
          and company_logo_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,100}$'));
  end if;
end;
$constraints$;


-- ── C. Where logos are kept ─────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-logos', 'event-logos', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880, -- 5 MB
      allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

drop policy if exists "Organisers upload event logos" on storage.objects;
create policy "Organisers upload event logos" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-logos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Organisers change their event logos" on storage.objects;
create policy "Organisers change their event logos" on storage.objects for update to authenticated
  using (bucket_id = 'event-logos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'event-logos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Organisers delete their event logos" on storage.objects;
create policy "Organisers delete their event logos" on storage.objects for delete to authenticated
  using (bucket_id = 'event-logos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Show the result, so you can see it worked.
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'event-logos';
