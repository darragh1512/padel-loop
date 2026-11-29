-- The founder dashboard: admin-only numbers on whether Padel Loop is working.
--
-- Everything is calculated inside the database by one function,
-- admin_dashboard(range), which refuses anyone who isn't an admin. It reads the
-- tables the app already has, plus four small records the app didn't keep
-- before, added here:
--   b) invite_events  — an invite shared, or an invite accepted
--   c) link_opens     — a shared game link opened (no visitor details)
--   d) game_leaves    — a player leaving a game, and how close to the start
--   e) games.cancelled_at and games.cancel_reason — when a game was cancelled,
--      and the organiser's reason if they gave one
-- These start empty, so the matching dashboard sections show "nothing yet"
-- until players use the app after this runs. Nothing existing is edited or
-- replaced, and no existing row changes (beyond the two new, empty columns).
-- Re-running is safe.
--
-- Run order: after 20261129150000_launch_signups.sql (the dashboard's launch-list
-- section reads that table). No pre-flight. Safe before or after the app
-- deploy: the app shows "not switched on yet" until this runs.

-- ── a) stop if what this file needs isn't there ─────────────────────────────
do $check$
declare
  t text;
begin
  foreach t in array array['games', 'game_players', 'messages', 'notifications', 'profiles', 'match_results',
                           'match_result_participants', 'reports', 'game_removals', 'launch_signups']
  loop
    if to_regclass('public.' || t) is null then
      raise exception 'STOPPED, nothing changed: table % does not exist. Send this message to Claude.', t;
    end if;
  end loop;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'games' and column_name = 'created_at') then
    raise exception 'STOPPED, nothing changed: games.created_at does not exist. Send this message to Claude.';
  end if;
  if to_regprocedure('public.is_admin()') is null then
    raise exception 'STOPPED, nothing changed: is_admin() does not exist. Send this message to Claude.';
  end if;
end;
$check$;

-- ── b) invites ──────────────────────────────────────────────────────────────
create table if not exists public.invite_events (
  id          bigint generated always as identity primary key,
  kind        text        not null check (kind in ('sent', 'accepted')),
  inviter_id  uuid        not null,
  invitee_id  uuid,                       -- set when accepted
  created_at  timestamptz not null default now()
);
create index if not exists invite_events_created_idx on public.invite_events (created_at);
alter table public.invite_events enable row level security;
drop policy if exists "Record your own invite" on public.invite_events;
create policy "Record your own invite"
  on public.invite_events for insert to authenticated
  with check (
    (kind = 'sent' and inviter_id = auth.uid() and invitee_id is null)
    or (kind = 'accepted' and invitee_id = auth.uid() and inviter_id <> auth.uid())
  );
-- No read rules: only admin_dashboard reads it.

-- ── c) shared links opened ──────────────────────────────────────────────────
create table if not exists public.link_opens (
  id         bigint generated always as identity primary key,
  game_id    bigint      not null,
  signed_in  boolean     not null default false,
  created_at timestamptz not null default now()
);
create index if not exists link_opens_created_idx on public.link_opens (created_at);
alter table public.link_opens enable row level security;
drop policy if exists "Count an opened link" on public.link_opens;
create policy "Count an opened link"
  on public.link_opens for insert to anon, authenticated
  with check (exists (select 1 from public.games g where g.id = link_opens.game_id));
-- No read rules. A flood limit, like the launch list's:
create or replace function public.limit_link_opens()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select count(*) from link_opens where created_at > now() - interval '1 minute') >= 120 then
    return null; -- quietly not counted; never an error for the visitor
  end if;
  new.signed_in := auth.uid() is not null;
  return new;
end;
$$;
revoke all on function public.limit_link_opens() from public, anon, authenticated;
drop trigger if exists trg_limit_link_opens on public.link_opens;
create trigger trg_limit_link_opens before insert on public.link_opens
  for each row execute function public.limit_link_opens();

-- ── d) players leaving games ────────────────────────────────────────────────
create table if not exists public.game_leaves (
  id           bigint generated always as identity primary key,
  game_id      bigint      not null,
  user_id      uuid        not null,
  left_at      timestamptz not null default now(),
  hours_before numeric     not null      -- how long before the start they left
);
create index if not exists game_leaves_left_idx on public.game_leaves (left_at);
alter table public.game_leaves enable row level security;
-- No rules at all: only the trigger below writes, only admin_dashboard reads.

create or replace function public.log_game_leave()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_time      timestamptz;
  v_cancelled boolean;
begin
  -- A game being deleted takes its players with it: not a leave.
  select game_time, lower(coalesce(status, '')) = 'cancelled' into v_time, v_cancelled from games where id = old.game_id;
  if not found then
    return old;
  end if;
  -- Leaving a game the organiser already cancelled is tidying up, not letting anyone down.
  if v_cancelled then
    return old;
  end if;
  -- Removed by the organiser: not the player's choice.
  if exists (select 1 from game_removals where game_id = old.game_id and user_id = old.user_id) then
    return old;
  end if;
  -- After the game has started is a tidy-up, not a late cancellation.
  if v_time <= now() then
    return old;
  end if;
  begin
    insert into game_leaves (game_id, user_id, hours_before)
    values (old.game_id, old.user_id, round(extract(epoch from (v_time - now())) / 3600.0, 1));
  exception when others then
    raise warning 'log_game_leave: %', sqlerrm; -- never stops someone leaving
  end;
  return old;
end;
$$;
revoke all on function public.log_game_leave() from public, anon, authenticated;
drop trigger if exists trg_log_game_leave on public.game_players;
create trigger trg_log_game_leave after delete on public.game_players
  for each row execute function public.log_game_leave();

-- ── e) when and why a game was cancelled ────────────────────────────────────
alter table public.games add column if not exists cancelled_at timestamptz;
alter table public.games add column if not exists cancel_reason text;
alter table public.games drop constraint if exists games_cancel_reason_chk;
alter table public.games add constraint games_cancel_reason_chk
  check (cancel_reason is null or cancel_reason in ('not_enough_players', 'court_unavailable', 'weather', 'plans_changed', 'other'));

create or replace function public.stamp_game_cancelled()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if lower(coalesce(new.status, '')) = 'cancelled' and lower(coalesce(old.status, '')) <> 'cancelled' then
    new.cancelled_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists trg_stamp_game_cancelled on public.games;
create trigger trg_stamp_game_cancelled before update on public.games
  for each row execute function public.stamp_game_cancelled();

-- ── f) the numbers ──────────────────────────────────────────────────────────
-- p_range: 'week' (last 7 days), '4weeks' (last 28 days) or 'all'.
-- The "Is it working?" section always compares the last 7 days with the 7
-- before, whatever range is picked.
create or replace function public.admin_dashboard(p_range text default 'week')
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_now   timestamptz := now();
  v_from  timestamptz;
  v_out   jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can see the dashboard.' using errcode = '42501';
  end if;
  v_from := case p_range when 'week' then v_now - interval '7 days'
                         when '4weeks' then v_now - interval '28 days'
                         else '-infinity'::timestamptz end;

  with
  -- Games with their player counts (players on the app + guests).
  g as (
    select gm.id, gm.created_by, gm.created_at, gm.game_time, gm.venue, gm.location, gm.skill_level,
           gm.max_players, coalesce(gm.guest_count, 0) as guests,
           lower(coalesce(gm.status, 'active')) = 'cancelled' as cancelled, gm.cancel_reason, gm.group_id,
           (select count(*) from game_players gp where gp.game_id = gm.id) as players,
           (select min(n.created_at) from notifications n where n.game_id = gm.id and n.type = 'game_full') as filled_at
    from games gm
  ),
  gx as (
    select g.*, (g.players + g.guests) as taken,
           (g.players + g.guests >= g.max_players or g.filled_at is not null) as filled,
           (not g.cancelled and g.game_time < v_now and g.players + g.guests >= 2) as played
    from g
  ),
  -- Games each player has played (happened, not cancelled, 2+ people).
  plays as (
    select gp.user_id, count(*) as n
    from game_players gp join gx on gx.id = gp.game_id
    where gx.played
    group by gp.user_id
  ),
  -- Who did something in a window: played, posted a game, or sent a message.
  activity as (
    select gp.user_id, gx.game_time as at from game_players gp join gx on gx.id = gp.game_id where gx.played
    union all select created_by, created_at from games where created_by is not null
    union all select user_id, created_at from messages
  ),
  signups as (select id, created_at from auth.users),
  weekly as (
    select
      w.label,
      (select count(distinct user_id) from activity a where a.at >= w.f and a.at < w.t) as active_players,
      (select count(*) from gx where gx.played and gx.game_time >= w.f and gx.game_time < w.t) as games_played,
      (select round(100.0 * count(*) filter (where gx.filled) / nullif(count(*), 0))
         from gx where gx.game_time >= w.f and gx.game_time < w.t and gx.game_time < v_now and gx.group_id is null) as fill_rate,
      (select round(100.0 * count(*) filter (where coalesce(p.n, 0) >= 2) / nullif(count(*), 0))
         from signups s left join plays p on p.user_id = s.id where s.created_at >= w.f and s.created_at < w.t) as second_game_rate
    from (values ('this_week', v_now - interval '7 days', v_now),
                 ('last_week', v_now - interval '14 days', v_now - interval '7 days')) as w(label, f, t)
  ),
  inrange as (select * from gx where gx.game_time >= v_from and gx.game_time < v_now)
  select jsonb_build_object(
    'range', p_range,
    'generated_at', v_now,

    'working', (select jsonb_object_agg(label, jsonb_build_object(
                  'active_players', active_players, 'games_played', games_played,
                  'fill_rate', fill_rate, 'second_game_rate', second_game_rate)) from weekly),

    'filling', jsonb_build_object(
      'avg_hours_to_fill', (select round(avg(extract(epoch from (gx.filled_at - gx.created_at)) / 3600.0)::numeric, 1)
                             from gx where gx.filled_at is not null and gx.created_at >= v_from),
      'games_in_range', (select count(*) from inrange),
      'cancelled', (select count(*) from inrange where cancelled),
      'never_filled', (select count(*) from inrange where not cancelled and not filled),
      'cancel_reasons', (select coalesce(jsonb_agg(jsonb_build_object('reason', r, 'count', c) order by c desc), '[]'::jsonb)
                          from (select coalesce(cancel_reason, 'none_given') as r, count(*) as c from inrange where cancelled group by 1) x),
      'unfilled_reasons', (select coalesce(jsonb_agg(jsonb_build_object('reason', r, 'count', c) order by c desc), '[]'::jsonb)
                            from (select case
                                    when game_time - created_at < interval '24 hours' then 'posted_late'
                                    when players <= 1 then 'nobody_joined'
                                    else 'partly_filled' end as r, count(*) as c
                                  from inrange where not cancelled and not filled group by 1) x),
      'created_grid', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'band', b, 'count', c)), '[]'::jsonb) from (
                        select extract(isodow from created_at at time zone 'Europe/Dublin')::int as d,
                               case when extract(hour from created_at at time zone 'Europe/Dublin') between 6 and 11 then 'morning'
                                    when extract(hour from created_at at time zone 'Europe/Dublin') between 12 and 16 then 'afternoon'
                                    when extract(hour from created_at at time zone 'Europe/Dublin') between 17 and 21 then 'evening'
                                    else 'night' end as b, count(*) as c
                        from gx where created_at >= v_from group by 1, 2) x),
      'filled_grid', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'band', b, 'count', c)), '[]'::jsonb) from (
                        select extract(isodow from filled_at at time zone 'Europe/Dublin')::int as d,
                               case when extract(hour from filled_at at time zone 'Europe/Dublin') between 6 and 11 then 'morning'
                                    when extract(hour from filled_at at time zone 'Europe/Dublin') between 12 and 16 then 'afternoon'
                                    when extract(hour from filled_at at time zone 'Europe/Dublin') between 17 and 21 then 'evening'
                                    else 'night' end as b, count(*) as c
                        from gx where filled_at is not null and filled_at >= v_from group by 1, 2) x)
    ),

    'where_who', jsonb_build_object(
      'clubs', (select coalesce(jsonb_agg(jsonb_build_object('venue', venue, 'area', location, 'games', c, 'players', p) order by c desc, venue), '[]'::jsonb)
                from (select venue, location, count(*) as c, sum(players) as p from gx
                      where gx.game_time >= v_from and not cancelled and group_id is null
                      group by venue, location order by count(*) desc, venue limit 8) x),
      -- A level is "short of games" when it has at least 5 players and its share
      -- of all players is at least 1.5 times its share of open games (over the
      -- picked range, or the last 4 weeks at most, including upcoming games).
      'levels', (select coalesce(jsonb_agg(jsonb_build_object('level', lvl, 'players', pl, 'games', gm,
                   'short_of_games', pl >= 5 and (gm = 0 or (pl::numeric / nullif(tp, 0))
                                                   >= 1.5 * (gm::numeric / nullif(tg, 0)))) order by ord), '[]'::jsonb)
                 from (select x0.*, sum(x0.pl) over () as tp, sum(x0.gm) over () as tg
                       from (select l.lvl, l.ord,
                                    (select count(*) from profiles pr where lower(pr.skill_level) = lower(l.lvl)) as pl,
                                    (select count(*) from gx where lower(gx.skill_level) = lower(l.lvl) and gx.game_time >= greatest(v_from, v_now - interval '28 days')
                                       and not gx.cancelled and gx.group_id is null) as gm
                             from (values ('Beginner', 1), ('Improver', 2), ('Intermediate', 3), ('Advanced', 4), ('Pro', 5)) as l(lvl, ord)) x0) x)
    ),

    'funnel', (select jsonb_build_object(
                 'signed_up', count(*),
                 'finished_welcome', count(*) filter (where pr.onboarded_at is not null),
                 'joined_first_game', count(*) filter (where exists (select 1 from game_players gp where gp.user_id = s.id)),
                 'played_first_game', count(*) filter (where coalesce(p.n, 0) >= 1),
                 'played_second_game', count(*) filter (where coalesce(p.n, 0) >= 2))
               from signups s left join profiles pr on pr.id = s.id left join plays p on p.user_id = s.id
               where s.created_at >= v_from),

    'word_of_mouth', jsonb_build_object(
      'invites_sent', (select count(*) from invite_events where kind = 'sent' and created_at >= v_from),
      'invites_accepted', (select count(*) from invite_events where kind = 'accepted' and created_at >= v_from),
      'links_opened', (select count(*) from link_opens where created_at >= v_from),
      'links_opened_signed_out', (select count(*) from link_opens where created_at >= v_from and not signed_in),
      'top_inviters', (select coalesce(jsonb_agg(jsonb_build_object('id', inviter_id, 'name', coalesce(pr.name, 'Player'), 'accepted', c) order by c desc), '[]'::jsonb)
                       from (select inviter_id, count(*) as c from invite_events where kind = 'accepted' and created_at >= v_from
                             group by inviter_id order by count(*) desc limit 5) x left join profiles pr on pr.id = x.inviter_id)
    ),

    'organisers', (select coalesce(jsonb_agg(jsonb_build_object('id', created_by, 'name', coalesce(pr.name, 'Player'), 'games', c, 'filled', f) order by c desc), '[]'::jsonb)
                   from (select created_by, count(*) as c, count(*) filter (where filled) as f from gx
                         where created_at >= v_from and created_by is not null
                         group by created_by order by count(*) desc limit 10) x left join profiles pr on pr.id = x.created_by),

    'reliability', (with
        ns as (select mrp.user_id from match_result_participants mrp join match_results mr on mr.id = mrp.result_id
               where mrp.attended = false and mr.status = 'confirmed' and coalesce(mr.confirmed_at, mr.created_at) >= v_from),
        lc as (select user_id from game_leaves where hours_before < 24 and left_at >= v_from),
        per as (select user_id, count(*) filter (where src = 'ns') as no_shows, count(*) filter (where src = 'lc') as late
                from (select user_id, 'ns' as src from ns union all select user_id, 'lc' from lc) u group by user_id)
      select jsonb_build_object(
        'no_shows', (select count(*) from ns),
        'late_cancellations', (select count(*) from lc),
        'repeat_offenders', (select coalesce(jsonb_agg(jsonb_build_object('id', per.user_id, 'name', coalesce(pr.name, 'Player'),
                               'no_shows', no_shows, 'late', late) order by no_shows + late desc), '[]'::jsonb)
                             from per left join profiles pr on pr.id = per.user_id where no_shows + late >= 2))),

    'results', (select jsonb_build_object(
                  'played', count(*),
                  'with_result', count(*) filter (where exists (select 1 from match_results mr where mr.game_id = inrange.id and mr.status = 'confirmed')),
                  'started', count(*) filter (where exists (select 1 from match_results mr where mr.game_id = inrange.id)))
                from inrange where played),

    'safety', jsonb_build_object(
      'open_reports', (select count(*) from reports where status = 'open'),
      'reviewing', (select count(*) from reports where status = 'reviewing')),

    'launch_list', jsonb_build_object(
      'total', (select count(*) from launch_signups),
      'in_range', (select count(*) from launch_signups where created_at >= v_from))
  ) into v_out;

  return v_out;
end;
$$;

revoke all on function public.admin_dashboard(text) from public, anon;
grant execute on function public.admin_dashboard(text) to authenticated;

-- The launch list itself, for the spreadsheet download. Admin only.
create or replace function public.admin_launch_signups()
returns table (email text, signed_up_at timestamptz, source text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can download the launch list.' using errcode = '42501';
  end if;
  return query select l.email, l.created_at, l.source from launch_signups l order by l.created_at;
end;
$$;
revoke all on function public.admin_launch_signups() from public, anon;
grant execute on function public.admin_launch_signups() to authenticated;
