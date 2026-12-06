-- ════════════════════════════════════════════════════════════════════════════
-- The founders' area: a private dashboard for Darragh, Lenny and Jonny
-- Written 6 December 2026. NOT APPLIED. Apply by hand in the SQL editor, after
-- a backup, following PROGRESS.md.
--
-- WHAT IT DOES
--   A. Safety check: stops, changing nothing, if the database isn't the shape
--      this was written for.
--   B. founder_access: the list of approved accounts. EMPTY when this runs:
--      nobody gets in until you add them by hand (PROGRESS.md has the exact
--      lines). Being on the list isn't enough on its own: the account must
--      also be an admin (profiles.is_admin), so two separate switches must
--      both be on. The app can't read or change this list.
--   C. is_founder(): true only for an approved admin.
--   D. founder_overview(days): every number on the dashboard, worked out in
--      the database, for approved founders only; anyone else gets an error and
--      no data. Sign-ups per day and week, active players, games created and
--      filled, fill rate, social nights, leagues, ladders and tournaments run,
--      top venues, week-to-week retention, reports waiting, and the latest
--      corporate enquiries.
--   E. founder_set_enquiry_status(): mark an enquiry contacted or closed.
--
-- WHAT IT DOESN'T DO
--   Gives nobody access. Changes no existing table, function or row. The old
--   /admin/dashboard keeps working exactly as before.
--
-- RUN ORDER: after 20261206140000_corporate_enquiries.sql. Idempotent.
-- ════════════════════════════════════════════════════════════════════════════


-- ── A. Safety check ─────────────────────────────────────────────────────────
do $check$
begin
  if to_regclass('public.corporate_enquiries') is null then
    raise exception 'STOPPED, nothing changed: run 20261206140000_corporate_enquiries.sql first. Send this message to Claude.';
  end if;
  if to_regprocedure('public.is_admin()') is null or to_regclass('public.reports') is null
     or to_regclass('public.game_players') is null or to_regclass('public.venues') is null then
    raise exception 'STOPPED, nothing changed: is_admin(), reports, game_players or venues is missing. Send this message to Claude.';
  end if;
end;
$check$;


-- ── B. Who's approved ───────────────────────────────────────────────────────
create table if not exists public.founder_access (
  user_id  uuid primary key references public.profiles(id) on delete cascade,
  label    text not null,                 -- "Darragh", "Lenny", "Jonny"
  added_at timestamptz not null default now(),
  constraint founder_access_label_len check (char_length(btrim(label)) between 1 and 40)
);
alter table public.founder_access enable row level security;
-- No rules at all: only the SQL editor reads or changes this list.
revoke all on public.founder_access from anon, authenticated;


-- ── C. The check ────────────────────────────────────────────────────────────
create or replace function public.is_founder()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
     and coalesce((select p.is_admin from profiles p where p.id = auth.uid()), false)
     and exists (select 1 from founder_access f where f.user_id = auth.uid());
$$;
revoke all on function public.is_founder() from public;
grant execute on function public.is_founder() to authenticated;


-- ── D. The numbers ──────────────────────────────────────────────────────────
create or replace function public.founder_overview(p_days integer default 28)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_days  integer := least(greatest(coalesce(p_days, 28), 7), 365);
  v_from  timestamptz := now() - make_interval(days => v_days);
  v_tz    text := 'Europe/Dublin';
  v_tournaments bigint := null;
  v_out   jsonb;
begin
  if not is_founder() then
    raise exception 'Only approved founders can see this.' using errcode = '42501';
  end if;
  -- Tournaments may not exist yet: count them only if their table does.
  if to_regclass('public.tournaments') is not null then
    execute 'select count(*) from public.tournaments where created_at >= $1' into v_tournaments using v_from;
  end if;

  with
  days as (
    select generate_series((now() at time zone v_tz)::date - (v_days - 1), (now() at time zone v_tz)::date, interval '1 day')::date as d
  ),
  weeks as (
    select generate_series(date_trunc('week', (now() at time zone v_tz) - interval '7 weeks')::date,
                           date_trunc('week', now() at time zone v_tz)::date, interval '7 days')::date as w
  ),
  -- Somebody is active in a week if they played in a game that week (not
  -- cancelled), created one, or played in a social night.
  activity as (
    select gp.user_id, date_trunc('week', g.game_time at time zone v_tz)::date as w
      from game_players gp join games g on g.id = gp.game_id
     where g.status <> 'cancelled' and g.game_time <= now()
    union
    select g.created_by, date_trunc('week', g.created_at at time zone v_tz)::date from games g where g.created_by is not null
    union
    select ep.user_id, date_trunc('week', e.starts_at at time zone v_tz)::date
      from event_players ep join events e on e.id = ep.event_id
     where ep.user_id is not null and e.status in ('live', 'finished')
  ),
  game_fill as (
    select g.id, g.created_at, g.status, g.venue, g.venue_id,
           (select count(*) from game_players gp where gp.game_id = g.id) + coalesce(g.guest_count, 0) >= g.max_players as filled
      from games g
  )
  select jsonb_build_object(
    'days', v_days,
    'generated_at', now(),
    'signups_by_day', (select jsonb_agg(jsonb_build_object('day', d, 'count',
                          (select count(*) from profiles p where (p.created_at at time zone v_tz)::date = days.d)) order by d) from days),
    'weeks', (select jsonb_agg(jsonb_build_object(
                'week', w,
                'signups', (select count(*) from profiles p where date_trunc('week', p.created_at at time zone v_tz)::date = weeks.w),
                'active', (select count(distinct a.user_id) from activity a where a.w = weeks.w),
                'games_created', (select count(*) from game_fill f where date_trunc('week', f.created_at at time zone v_tz)::date = weeks.w),
                'games_filled', (select count(*) from game_fill f where date_trunc('week', f.created_at at time zone v_tz)::date = weeks.w
                                   and f.filled and f.status <> 'cancelled'),
                -- Of the players active this week, how many were active the week after.
                'came_back', (select count(distinct a.user_id) from activity a
                               where a.w = weeks.w and exists (select 1 from activity b where b.user_id = a.user_id and b.w = weeks.w + 7)),
                'next_week_over', (weeks.w + 7) <= date_trunc('week', now() at time zone v_tz)::date
              ) order by w) from weeks),
    'totals', jsonb_build_object(
      'players', (select count(*) from profiles),
      'signups', (select count(*) from profiles where created_at >= v_from),
      'active', (select count(distinct a.user_id) from activity a where a.w >= date_trunc('week', v_from at time zone v_tz)::date),
      'games_created', (select count(*) from game_fill where created_at >= v_from),
      'games_filled', (select count(*) from game_fill where created_at >= v_from and filled and status <> 'cancelled'),
      'games_cancelled', (select count(*) from game_fill where created_at >= v_from and status = 'cancelled'),
      'events_run', (select count(*) from events where status in ('live', 'finished') and starts_at >= v_from),
      'event_players', (select count(*) from event_players ep join events e on e.id = ep.event_id
                         where e.status in ('live', 'finished') and e.starts_at >= v_from),
      'leagues', (select count(*) from leagues where created_at >= v_from),
      'ladders', (select count(*) from ladders where created_at >= v_from),
      'tournaments', v_tournaments,
      'reports_waiting', (select count(*) from reports where status = 'open'),
      'enquiries_new', (select count(*) from corporate_enquiries where status = 'new')
    ),
    'top_venues', (select coalesce(jsonb_agg(x order by x->>'games' desc), '[]'::jsonb) from (
        select jsonb_build_object('name', coalesce(v.name, f.venue), 'games', count(*),
                                  'filled', count(*) filter (where f.filled)) as x
          from game_fill f left join venues v on v.id = f.venue_id
         where f.created_at >= v_from and f.status <> 'cancelled'
         group by coalesce(v.name, f.venue)
         order by count(*) desc, coalesce(v.name, f.venue)
         limit 6) t),
    'enquiries', (select coalesce(jsonb_agg(jsonb_build_object(
                     'id', c.id, 'company', c.company, 'contact_name', c.contact_name, 'email', c.email, 'phone', c.phone,
                     'team_size', c.team_size, 'preferred_dates', c.preferred_dates, 'venue_preference', c.venue_preference,
                     'package', c.package, 'message', c.message, 'status', c.status, 'created_at', c.created_at)
                   order by c.created_at desc), '[]'::jsonb)
                   from (select * from corporate_enquiries order by created_at desc limit 25) c)
  ) into v_out;
  return v_out;
end;
$$;
revoke all on function public.founder_overview(integer) from public, anon;
grant execute on function public.founder_overview(integer) to authenticated;


-- ── E. Enquiry status ───────────────────────────────────────────────────────
create or replace function public.founder_set_enquiry_status(p_id bigint, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_founder() then
    raise exception 'Only approved founders can do this.' using errcode = '42501';
  end if;
  if p_status not in ('new', 'contacted', 'closed') then
    raise exception 'Unknown status' using errcode = 'P0001';
  end if;
  update corporate_enquiries set status = p_status where id = p_id;
end;
$$;
revoke all on function public.founder_set_enquiry_status(bigint, text) from public, anon;
grant execute on function public.founder_set_enquiry_status(bigint, text) to authenticated;
