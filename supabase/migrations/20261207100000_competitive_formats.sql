-- ════════════════════════════════════════════════════════════════════════════
-- Competitive social nights and tournaments
-- Written 7 December 2026. NOT APPLIED. Apply by hand in the SQL editor, after
-- a backup, following PROGRESS.md.
--
-- WHAT IT DOES
--   Social nights (Americano, Mexicano) and tournaments can now be
--   Competitive. They follow the level rules normal games already use:
--     - a match counts only when all four players are on the app (no guests);
--     - each of the four enters the score, and only when all four have
--       entered the SAME score is it confirmed;
--     - any difference makes it disputed, and a disputed match never moves a
--       level (that's final: it can't be un-disputed);
--     - the organiser can still enter or correct a score so the night goes on,
--       but the organiser's entry isn't one of the four (unless they played).
--   Americano and Mexicano matches are short (one game to 16–32 points), so a
--   confirmed one moves levels by a quarter (0.25) of a normal match, and
--   four of them add one match towards reliability. Tournament matches count
--   in full.
--
--   A. Safety check: stops, changing nothing, if the database isn't the shape
--      this was written for.
--   B. New columns: events.play_type may be 'competitive';
--      tournaments.play_type; profiles.level_short_matches;
--      event_matches.level_state and tournament_matches.level_state
--      (null for friendly; waiting, confirmed, disputed, draw or unrated).
--   C. event_score_entries and tournament_score_entries: each player's own
--      entry of a match's score, and the level change it brought.
--   D. apply_format_level(): the level maths from apply_result_level()
--      (20261206100000), with a weight. Same maths as src/lib/level.ts.
--   E. Social nights: a new match starts "waiting" (or "unrated" with a
--      guest); enter_event_score() now also records the player's entry and
--      locks a confirmed score; event_confirm_score() lets each player confirm
--      (also after the night has finished); Friendly/Competitive can't change
--      once the night has started.
--   F. Tournaments: the same, through tournament_score() and
--      tournament_confirm_score(). If all four agree on a different score
--      from the bracket's, the bracket is corrected when it still can be;
--      once the next round has been played, the match is disputed instead.
--   G. set_starting_level() and protect_profile_columns() also look at
--      level_short_matches (a starting level can't be reset after a counted
--      short match; players can't edit the count).
--
-- WHAT IT DOESN'T DO
--   Changes no existing row: every existing night and tournament stays
--   Friendly. Normal games and their levels are untouched.
--
-- RUN ORDER: after 20261206160000_tournaments.sql (it checks, and stops if
-- not). Idempotent: safe to run again from the top.
-- ════════════════════════════════════════════════════════════════════════════


-- ── A. Safety check ─────────────────────────────────────────────────────────
do $check$
begin
  if to_regclass('public.tournament_matches') is null then
    raise exception 'STOPPED, nothing changed: run 20261206160000_tournaments.sql first. Send this message to Claude.';
  end if;
  if to_regclass('public.event_matches') is null then
    raise exception 'STOPPED, nothing changed: run 20261206120000_social_events.sql first. Send this message to Claude.';
  end if;
  if to_regprocedure('public.level_reliability(integer)') is null or to_regprocedure('public.level_round2(numeric)') is null then
    raise exception 'STOPPED, nothing changed: run 20261206100000_levels_0_to_7.sql first. Send this message to Claude.';
  end if;
end;
$check$;


-- ── B. New columns ──────────────────────────────────────────────────────────
alter table public.events drop constraint if exists events_play_type;
alter table public.events add constraint events_play_type check (play_type in ('friendly', 'competitive'));

alter table public.tournaments add column if not exists play_type text not null default 'friendly';
alter table public.profiles add column if not exists level_short_matches integer not null default 0;
alter table public.event_matches add column if not exists level_state text;
alter table public.tournament_matches add column if not exists level_state text;

do $constraints$
begin
  if not exists (select 1 from pg_constraint where conname = 'tournaments_play_type') then
    alter table public.tournaments add constraint tournaments_play_type check (play_type in ('friendly', 'competitive'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'event_matches_level_state') then
    alter table public.event_matches add constraint event_matches_level_state
      check (level_state is null or level_state in ('waiting', 'confirmed', 'disputed', 'draw', 'unrated'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tournament_matches_level_state') then
    alter table public.tournament_matches add constraint tournament_matches_level_state
      check (level_state is null or level_state in ('waiting', 'confirmed', 'disputed', 'draw', 'unrated'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_level_short_matches') then
    alter table public.profiles add constraint profiles_level_short_matches check (level_short_matches >= 0);
  end if;
end;
$constraints$;


-- ── C. Each player's entry of a score ───────────────────────────────────────
create table if not exists public.event_score_entries (
  match_id     bigint not null references public.event_matches(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  score1       integer not null,
  score2       integer not null,
  level_change numeric(4,2),
  entered_at   timestamptz not null default now(),
  primary key (match_id, user_id),
  constraint event_score_entries_scores check (score1 between 0 and 99 and score2 between 0 and 99)
);

create table if not exists public.tournament_score_entries (
  match_id     bigint not null references public.tournament_matches(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  score1       integer not null,
  score2       integer not null,
  level_change numeric(4,2),
  entered_at   timestamptz not null default now(),
  primary key (match_id, user_id),
  constraint tournament_score_entries_scores check (score1 between 0 and 99 and score2 between 0 and 99 and score1 <> score2)
);

alter table public.event_score_entries enable row level security;
alter table public.tournament_score_entries enable row level security;
-- Anyone who can see the night can see who has confirmed (the pages are
-- shareable). Entries are written only by the functions below.
drop policy if exists "Anyone can see event score entries" on public.event_score_entries;
create policy "Anyone can see event score entries" on public.event_score_entries for select to anon, authenticated using (true);
drop policy if exists "Anyone can see tournament score entries" on public.tournament_score_entries;
create policy "Anyone can see tournament score entries" on public.tournament_score_entries for select to anon, authenticated using (true);
grant select on public.event_score_entries, public.tournament_score_entries to anon, authenticated;


-- ── D. The level maths, with a weight ───────────────────────────────────────
-- Moves the four players' levels for one confirmed match and returns each
-- player's change as {"<user id>": change}. p_weight is 1 for a full match,
-- 0.25 for a short one. Internal: only the functions below call it.
create or replace function public.apply_format_level(p_team1 uuid[], p_team2 uuid[], p_winner integer, p_weight numeric)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_avg1   numeric;
  v_avg2   numeric;
  p        record;
  v_expect numeric;
  v_k      numeric;
  v_new    numeric;
  v_change numeric;
  v_out    jsonb := '{}'::jsonb;
begin
  -- A player without a level yet plays as 3.5, as in apply_result_level().
  select avg(coalesce(level, 3.5)) into v_avg1 from profiles where id = any (p_team1);
  select avg(coalesce(level, 3.5)) into v_avg2 from profiles where id = any (p_team2);
  if v_avg1 is null or v_avg2 is null then
    return v_out;
  end if;

  for p in
    select pr.id, case when pr.id = any (p_team1) then 1 else 2 end as team,
           coalesce(pr.level, 3.5) as level, coalesce(pr.level_matches, 0) as matches,
           coalesce(pr.level_short_matches, 0) as shorts
    from profiles pr
    where pr.id = any (p_team1 || p_team2)
    for update
  loop
    v_expect := 1 / (1 + power(10::numeric,
                  ((case when p.team = 1 then v_avg2 else v_avg1 end) - (case when p.team = 1 then v_avg1 else v_avg2 end)) / 1.2));
    v_k      := (0.30 - 0.24 * public.level_reliability(p.matches) / 100.0) * p_weight;
    v_change := public.level_round2(v_k * ((case when p.team = p_winner then 1 else 0 end) - v_expect));
    v_new    := public.level_round2(least(7, greatest(0, p.level + v_change)));
    v_change := public.level_round2(v_new - p.level);

    update profiles
    set level = v_new,
        level_matches = p.matches + case when p_weight >= 1 then 1
                                         when (p.shorts + 1) % 4 = 0 then 1 else 0 end,
        level_short_matches = p.shorts + case when p_weight >= 1 then 0 else 1 end,
        level_source = coalesce(level_source, 'results')
    where id = p.id;

    v_out := v_out || jsonb_build_object(p.id::text, v_change);
  end loop;
  return v_out;
end;
$$;
revoke all on function public.apply_format_level(uuid[], uuid[], integer, numeric) from public, anon, authenticated;


-- ── E. Social nights ────────────────────────────────────────────────────────

-- The app user behind each place on a court (null for a guest), team 1 first.
create or replace function public.event_match_users(m public.event_matches)
returns uuid[]
language sql stable security definer set search_path = public as $$
  select array[(select user_id from event_players where id = m.team1_a),
               (select user_id from event_players where id = m.team1_b),
               (select user_id from event_players where id = m.team2_a),
               (select user_id from event_players where id = m.team2_b)]
$$;
revoke all on function public.event_match_users(public.event_matches) from public, anon, authenticated;

-- Four different app players, or the match can't count.
create or replace function public.four_app_players(u uuid[])
returns boolean
language sql immutable as $$
  select cardinality(u) = 4 and array_position(u, null) is null
     and (select count(distinct x) from unnest(u) x) = 4
$$;

-- A new court in a competitive night starts "waiting" (or "unrated" with a guest).
create or replace function public.event_match_level_state()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select play_type from events where id = new.event_id) = 'competitive' then
    new.level_state := case when four_app_players(event_match_users(new)) then 'waiting' else 'unrated' end;
  else
    new.level_state := null;
  end if;
  return new;
end;
$$;
revoke all on function public.event_match_level_state() from public, anon, authenticated;
drop trigger if exists trg_event_match_level_state on public.event_matches;
create trigger trg_event_match_level_state before insert on public.event_matches
  for each row execute function public.event_match_level_state();

-- Friendly/Competitive is chosen before the night starts.
create or replace function public.guard_event_play_type()
returns trigger
language plpgsql set search_path = public as $$
begin
  if new.play_type is distinct from old.play_type and old.status <> 'open' then
    raise exception 'The night has started, so it can''t switch between Friendly and Competitive.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guard_event_play_type on public.events;
create trigger trg_guard_event_play_type before update of play_type on public.events
  for each row execute function public.guard_event_play_type();

-- Looks at a court's entries and, when all four agree, confirms it and moves
-- levels (internal). Returns the court's state.
create or replace function public.event_level_check(p_match_id bigint)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  mt       public.event_matches;
  u        uuid[];
  n        integer;
  variants integer;
  s1       integer;
  s2       integer;
  changes  jsonb;
begin
  select * into mt from event_matches where id = p_match_id for update;
  if not found or mt.level_state is distinct from 'waiting' then
    return mt.level_state;   -- friendly, or already decided
  end if;
  u := event_match_users(mt);
  if not four_app_players(u) then
    update event_matches set level_state = 'unrated' where id = p_match_id;
    return 'unrated';
  end if;
  select count(*), count(distinct (score1, score2)) into n, variants
    from event_score_entries where match_id = p_match_id and user_id = any (u);
  if n < 4 then
    return 'waiting';
  end if;
  if variants > 1 then
    update event_matches set level_state = 'disputed' where id = p_match_id;
    return 'disputed';
  end if;
  select score1, score2 into s1, s2 from event_score_entries where match_id = p_match_id and user_id = any (u) limit 1;
  if s1 = s2 then
    update event_matches set level_state = 'draw', score1 = s1, score2 = s2 where id = p_match_id;
    return 'draw';
  end if;
  -- All four agree: that's the score, and levels move by a quarter.
  update event_matches set level_state = 'confirmed', score1 = s1, score2 = s2 where id = p_match_id;
  changes := apply_format_level(u[1:2], u[3:4], case when s1 > s2 then 1 else 2 end, 0.25);
  update event_score_entries set level_change = (changes ->> user_id::text)::numeric
   where match_id = p_match_id and user_id = any (u);
  return 'confirmed';
end;
$$;
revoke all on function public.event_level_check(bigint) from public, anon, authenticated;

-- Saves the caller's own entry (internal; the callers check who they are).
create or replace function public.event_record_entry(p_match_id bigint, p_score1 integer, p_score2 integer)
returns void
language sql security definer set search_path = public as $$
  insert into event_score_entries (match_id, user_id, score1, score2)
  values (p_match_id, auth.uid(), p_score1, p_score2)
  on conflict (match_id, user_id) do update
    set score1 = excluded.score1, score2 = excluded.score2, entered_at = now()
$$;
revoke all on function public.event_record_entry(bigint, integer, integer) from public, anon, authenticated;

-- enter_event_score: as before (20261206120000), plus: a confirmed score is
-- locked, and in a competitive night a player's score is also their entry.
create or replace function public.enter_event_score(p_match_id bigint, p_score1 integer, p_score2 integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.events;
  mt public.event_matches;
  on_court boolean;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (select 1 from suspensions where user_id = auth.uid()) then
    raise exception 'Your account is suspended. Contact Padel Loop support if you think this is a mistake.' using errcode = '42501';
  end if;
  select * into mt from event_matches where id = p_match_id for update;
  if not found then raise exception 'Match not found' using errcode = 'P0002'; end if;
  select * into e from events where id = mt.event_id;
  if e.status <> 'live' then raise exception 'Scores can only be entered while the event is on' using errcode = 'P0001'; end if;
  on_court := exists (select 1 from event_players p
                       where p.id in (mt.team1_a, mt.team1_b, mt.team2_a, mt.team2_b) and p.user_id = auth.uid());
  if e.organiser_id <> auth.uid() and not on_court then
    raise exception 'Only the organiser or a player on this court can enter its score' using errcode = '42501';
  end if;
  if p_score1 is null or p_score2 is null or p_score1 < 0 or p_score2 < 0 or p_score1 > 99 or p_score2 > 99 then
    raise exception 'Scores must be between 0 and 99' using errcode = 'P0001';
  end if;
  if e.scoring = 'points' and p_score1 + p_score2 <> e.points_per_match then
    raise exception 'The two scores must add up to %', e.points_per_match using errcode = 'P0001';
  end if;
  if mt.level_state in ('confirmed', 'draw') then
    raise exception 'All four players confirmed this score, so it can''t change' using errcode = 'P0001';
  end if;
  update event_matches set score1 = p_score1, score2 = p_score2, entered_by = auth.uid(), entered_at = now()
   where id = p_match_id;
  if mt.level_state = 'waiting' and on_court then
    perform event_record_entry(p_match_id, p_score1, p_score2);
    perform event_level_check(p_match_id);
  end if;
end;
$$;
revoke all on function public.enter_event_score(bigint, integer, integer) from public, anon;
grant execute on function public.enter_event_score(bigint, integer, integer) to authenticated;

-- event_confirm_score: one of the four players on a competitive court enters
-- the score as they saw it (the same as shown to confirm; a different one to
-- dispute). Works during the night and after it has finished. Doesn't change
-- the score on the table until all four agree. Returns the court's state.
create or replace function public.event_confirm_score(p_match_id bigint, p_score1 integer, p_score2 integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.events;
  mt public.event_matches;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (select 1 from suspensions where user_id = auth.uid()) then
    raise exception 'Your account is suspended. Contact Padel Loop support if you think this is a mistake.' using errcode = '42501';
  end if;
  select * into mt from event_matches where id = p_match_id for update;
  if not found then raise exception 'Match not found' using errcode = 'P0002'; end if;
  select * into e from events where id = mt.event_id;
  if not exists (select 1 from event_players p
                  where p.id in (mt.team1_a, mt.team1_b, mt.team2_a, mt.team2_b) and p.user_id = auth.uid()) then
    raise exception 'Only the four players on this court can confirm its score' using errcode = '42501';
  end if;
  if e.status not in ('live', 'finished') then raise exception 'This night isn''t on' using errcode = 'P0001'; end if;
  if mt.level_state is null then raise exception 'This is a friendly night: there''s nothing to confirm' using errcode = 'P0001'; end if;
  if mt.level_state = 'unrated' then raise exception 'A guest played on this court, so it doesn''t count for levels' using errcode = 'P0001'; end if;
  if mt.level_state = 'disputed' then raise exception 'The four scores didn''t match, so this match won''t change levels' using errcode = 'P0001'; end if;
  if mt.level_state in ('confirmed', 'draw') then return mt.level_state; end if;
  if mt.score1 is null then raise exception 'Enter the score first' using errcode = 'P0001'; end if;
  if p_score1 is null or p_score2 is null or p_score1 < 0 or p_score2 < 0 or p_score1 > 99 or p_score2 > 99 then
    raise exception 'Scores must be between 0 and 99' using errcode = 'P0001';
  end if;
  if e.scoring = 'points' and p_score1 + p_score2 <> e.points_per_match then
    raise exception 'The two scores must add up to %', e.points_per_match using errcode = 'P0001';
  end if;
  perform event_record_entry(p_match_id, p_score1, p_score2);
  return event_level_check(p_match_id);
end;
$$;
revoke all on function public.event_confirm_score(bigint, integer, integer) from public, anon;
grant execute on function public.event_confirm_score(bigint, integer, integer) to authenticated;


-- ── F. Tournaments ──────────────────────────────────────────────────────────

-- The four app users in a match (null for a partner typed by name), pair 1 first.
create or replace function public.tournament_match_users(m public.tournament_matches)
returns uuid[]
language sql stable security definer set search_path = public as $$
  select array[(select user_id from tournament_entries where id = m.entry1),
               (select partner_id from tournament_entries where id = m.entry1),
               (select user_id from tournament_entries where id = m.entry2),
               (select partner_id from tournament_entries where id = m.entry2)]
$$;
revoke all on function public.tournament_match_users(public.tournament_matches) from public, anon, authenticated;

-- Like event_level_check (internal). Full weight. If all four agree on a score
-- that isn't the bracket's, the bracket is corrected while it still can be
-- (the next round not yet played); after that the match is disputed.
create or replace function public.tournament_level_check(p_match_id bigint)
returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m        public.tournament_matches;
  u        uuid[];
  n        integer;
  variants integer;
  s1       integer;
  s2       integer;
  changes  jsonb;
  nxt      public.tournament_matches;
begin
  select * into m from tournament_matches where id = p_match_id for update;
  if not found or (select play_type from tournaments where id = m.tournament_id) <> 'competitive'
     or m.level_state in ('confirmed', 'disputed', 'draw', 'unrated') then
    return m.level_state;
  end if;
  if m.entry1 is null or m.entry2 is null then return null; end if;
  u := tournament_match_users(m);
  if not four_app_players(u) then
    update tournament_matches set level_state = 'unrated' where id = p_match_id;
    return 'unrated';
  end if;
  select count(*), count(distinct (score1, score2)) into n, variants
    from tournament_score_entries where match_id = p_match_id and user_id = any (u);
  if n < 4 then
    update tournament_matches set level_state = 'waiting' where id = p_match_id;
    return 'waiting';
  end if;
  if variants > 1 then
    update tournament_matches set level_state = 'disputed' where id = p_match_id;
    return 'disputed';
  end if;
  select score1, score2 into s1, s2 from tournament_score_entries where match_id = p_match_id and user_id = any (u) limit 1;
  if (s1, s2) is distinct from (m.score1, m.score2) then
    if m.stage = 'knockout' then
      select * into nxt from tournament_matches
       where tournament_id = m.tournament_id and stage = 'knockout' and round = m.round + 1 and slot = m.slot / 2;
      if found and nxt.score1 is not null then
        update tournament_matches set level_state = 'disputed' where id = p_match_id;
        return 'disputed';
      end if;
    elsif (select status from tournaments where id = m.tournament_id) <> 'groups' then
      update tournament_matches set level_state = 'disputed' where id = p_match_id;
      return 'disputed';
    end if;
    update tournament_matches
       set score1 = s1, score2 = s2, winner = case when s1 > s2 then m.entry1 else m.entry2 end
     where id = p_match_id;
    perform tournament_advance(p_match_id);
  end if;
  update tournament_matches set level_state = 'confirmed' where id = p_match_id;
  changes := apply_format_level(u[1:2], u[3:4], case when s1 > s2 then 1 else 2 end, 1);
  update tournament_score_entries set level_change = (changes ->> user_id::text)::numeric
   where match_id = p_match_id and user_id = any (u);
  return 'confirmed';
end;
$$;
revoke all on function public.tournament_level_check(bigint) from public, anon, authenticated;

create or replace function public.tournament_record_entry(p_match_id bigint, p_score1 integer, p_score2 integer)
returns void
language sql security definer set search_path = public as $$
  insert into tournament_score_entries (match_id, user_id, score1, score2)
  values (p_match_id, auth.uid(), p_score1, p_score2)
  on conflict (match_id, user_id) do update
    set score1 = excluded.score1, score2 = excluded.score2, entered_at = now()
$$;
revoke all on function public.tournament_record_entry(bigint, integer, integer) from public, anon, authenticated;

-- tournament_score: as before (20261206160000), plus: a confirmed score is
-- locked, and in a competitive tournament a player's score is also their entry.
create or replace function public.tournament_score(p_match_id bigint, p_score1 integer, p_score2 integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  m public.tournament_matches;
  t public.tournaments;
  nxt public.tournament_matches;
  in_match boolean;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (select 1 from suspensions where user_id = auth.uid()) then
    raise exception 'Your account is suspended. Contact Padel Loop support if you think this is a mistake.' using errcode = '42501';
  end if;
  select * into m from tournament_matches where id = p_match_id for update;
  if not found then raise exception 'Match not found' using errcode = 'P0002'; end if;
  select * into t from tournaments where id = m.tournament_id for update;
  in_match := exists (select 1 from tournament_entries e where e.id in (m.entry1, m.entry2) and auth.uid() in (e.user_id, e.partner_id));
  if t.organiser_id <> auth.uid() and not in_match then
    raise exception 'Only the organiser or a player in this match can enter its score' using errcode = '42501';
  end if;
  if m.entry1 is null or m.entry2 is null then raise exception 'Both pairs aren''t known yet' using errcode = 'P0001'; end if;
  if t.status not in ('groups', 'knockout') or (m.stage = 'group' and t.status <> 'groups') then
    raise exception 'Scores for this stage are closed' using errcode = 'P0001';
  end if;
  if p_score1 is null or p_score2 is null or p_score1 = p_score2 or least(p_score1, p_score2) < 0 or greatest(p_score1, p_score2) > 99 then
    raise exception 'Enter both scores; there has to be a winner' using errcode = 'P0001';
  end if;
  if m.level_state = 'confirmed' then
    raise exception 'All four players confirmed this score, so it can''t change' using errcode = 'P0001';
  end if;
  if m.stage = 'knockout' then
    select * into nxt from tournament_matches
     where tournament_id = m.tournament_id and stage = 'knockout' and round = m.round + 1 and slot = m.slot / 2;
    if found and nxt.score1 is not null then
      raise exception 'The next round has already been played, so this score can''t change' using errcode = 'P0001';
    end if;
  end if;
  update tournament_matches
     set score1 = p_score1, score2 = p_score2, winner = case when p_score1 > p_score2 then m.entry1 else m.entry2 end
   where id = m.id;
  perform tournament_advance(m.id);
  if t.play_type = 'competitive' and in_match then
    perform tournament_record_entry(p_match_id, p_score1, p_score2);
  end if;
  if t.play_type = 'competitive' then
    perform tournament_level_check(p_match_id);
  end if;
end;
$$;
revoke all on function public.tournament_score(bigint, integer, integer) from public, anon;
grant execute on function public.tournament_score(bigint, integer, integer) to authenticated;

-- tournament_confirm_score: one of the four players confirms (or disputes) a
-- match's score, also after the tournament has finished. Returns the state.
create or replace function public.tournament_confirm_score(p_match_id bigint, p_score1 integer, p_score2 integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.tournament_matches;
  t public.tournaments;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (select 1 from suspensions where user_id = auth.uid()) then
    raise exception 'Your account is suspended. Contact Padel Loop support if you think this is a mistake.' using errcode = '42501';
  end if;
  select * into m from tournament_matches where id = p_match_id for update;
  if not found then raise exception 'Match not found' using errcode = 'P0002'; end if;
  select * into t from tournaments where id = m.tournament_id;
  if not exists (select 1 from tournament_entries e where e.id in (m.entry1, m.entry2) and auth.uid() in (e.user_id, e.partner_id)) then
    raise exception 'Only the four players in this match can confirm its score' using errcode = '42501';
  end if;
  if t.play_type <> 'competitive' then raise exception 'This is a friendly tournament: there''s nothing to confirm' using errcode = 'P0001'; end if;
  if t.status not in ('groups', 'knockout', 'finished') then raise exception 'This tournament isn''t on' using errcode = 'P0001'; end if;
  if m.score1 is null then raise exception 'Enter the score first' using errcode = 'P0001'; end if;
  if m.level_state = 'unrated' then raise exception 'A partner isn''t on Padel Loop, so this match doesn''t count for levels' using errcode = 'P0001'; end if;
  if m.level_state = 'disputed' then raise exception 'The four scores didn''t match, so this match won''t change levels' using errcode = 'P0001'; end if;
  if m.level_state = 'confirmed' then return 'confirmed'; end if;
  if p_score1 is null or p_score2 is null or p_score1 = p_score2 or least(p_score1, p_score2) < 0 or greatest(p_score1, p_score2) > 99 then
    raise exception 'Enter both scores; there has to be a winner' using errcode = 'P0001';
  end if;
  perform tournament_record_entry(p_match_id, p_score1, p_score2);
  return tournament_level_check(p_match_id);
end;
$$;
revoke all on function public.tournament_confirm_score(bigint, integer, integer) from public, anon;
grant execute on function public.tournament_confirm_score(bigint, integer, integer) to authenticated;


-- ── G. Starting levels and the protected columns ────────────────────────────
-- set_starting_level: as in 20261206100000, but a counted short match also
-- locks the starting level.
create or replace function public.set_starting_level(p_level numeric, p_source text)
returns numeric
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid     uuid := auth.uid();
  v_matches int;
  v_shorts  int;
  v_level   numeric;
begin
  if v_uid is null then
    raise exception 'Please log in again.';
  end if;
  if p_source not in ('questionnaire', 'playtomic') then
    raise exception 'Choose the questionnaire or a Playtomic level.';
  end if;
  if p_level is null or p_level < 0 or p_level > 7 then
    raise exception 'A level is a number from 0 to 7.';
  end if;

  select level_matches, level_short_matches into v_matches, v_shorts from profiles where id = v_uid for update;
  if not found then
    raise exception 'We couldn''t find your profile.';
  end if;
  if v_matches > 0 or coalesce(v_shorts, 0) > 0 then
    raise exception 'Your level now comes from your match results, so it can''t be set by hand.';
  end if;

  v_level := round(p_level, 2);
  update profiles
  set level = v_level,
      level_source = p_source,
      skill_level = case when v_level < 2 then 'Beginner' when v_level < 3 then 'Improver'
                         when v_level < 4 then 'Intermediate' when v_level < 5 then 'Advanced'
                         else 'Pro' end
  where id = v_uid;
  return v_level;
end;
$$;

revoke all on function public.set_starting_level(numeric, text) from public, anon;
grant execute on function public.set_starting_level(numeric, text) to authenticated;

-- protect_profile_columns: as in 20261206100000, plus level_short_matches.
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.is_admin := false;
    new.rating := public.skill_base_rating(new.skill_level);
    new.level := null;
    new.level_matches := 0;
    new.level_source := null;
    new.level_short_matches := 0;
    return new;
  end if;
  if new.is_admin is distinct from old.is_admin then
    raise exception 'Only Padel Loop can change who is an admin.' using errcode = '42501';
  end if;
  if new.rating is distinct from old.rating then
    raise exception 'Ratings change only through confirmed match results.' using errcode = '42501';
  end if;
  if new.level is distinct from old.level
     or new.level_matches is distinct from old.level_matches
     or new.level_source is distinct from old.level_source
     or new.level_short_matches is distinct from old.level_short_matches then
    raise exception 'Levels change only through the level questions or confirmed match results.' using errcode = '42501';
  end if;
  return new;
end;
$$;
