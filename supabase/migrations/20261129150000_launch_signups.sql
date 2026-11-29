-- The "tell me when it's on the App Store" email list, for the landing page.
--
-- Anyone, signed in or not, can add an email address. Nobody can read the list
-- through the app, not even signed-in players: the owner reads it in the
-- Supabase dashboard (Table Editor → launch_signups) when it's time to email.
--
-- Each address is stored once (a second sign-up says "you're already on the
-- list"), only if it looks like an email address, and only up to 254
-- characters. A simple limit stops one visitor flooding the list: at most 20
-- sign-ups a minute across the whole site.
--
-- Nothing existing is edited. Re-running is safe.
--
-- Run order: any time. No pre-flight. Safe before or after the app deploy:
-- until this runs, the form says sign-ups aren't open yet.

-- ── a) the list ─────────────────────────────────────────────────────────────
create table if not exists public.launch_signups (
  id         bigint generated always as identity primary key,
  email      text        not null,
  source     text        not null default 'landing',
  created_at timestamptz not null default now(),
  constraint launch_signups_email_len check (char_length(email) between 5 and 254),
  constraint launch_signups_email_shape check (email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  constraint launch_signups_source_len check (char_length(source) <= 40)
);

-- One row per address, whatever the capitals.
create unique index if not exists launch_signups_email_key on public.launch_signups (lower(email));

alter table public.launch_signups enable row level security;

drop policy if exists "Anyone can join the launch list" on public.launch_signups;
create policy "Anyone can join the launch list"
  on public.launch_signups for insert to anon, authenticated
  with check (true);
-- No select, update or delete rules: the list can't be read or changed from the app.

-- ── b) a flood limit ────────────────────────────────────────────────────────
create or replace function public.limit_launch_signups()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.email := lower(btrim(new.email));
  if (select count(*) from launch_signups where created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Lots of people are signing up right now. Please try again in a minute.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.limit_launch_signups() from public, anon, authenticated;

drop trigger if exists trg_limit_launch_signups on public.launch_signups;
create trigger trg_limit_launch_signups
  before insert on public.launch_signups
  for each row execute function public.limit_launch_signups();
