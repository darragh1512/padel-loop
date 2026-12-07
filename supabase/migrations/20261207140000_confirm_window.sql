-- ════════════════════════════════════════════════════════════════════════════
-- Late score confirmations: 48 hours after the match, then closed
-- Written 7 December 2026. NOT APPLIED. Apply by hand in the SQL editor, after
-- a backup, following PROGRESS.md.
--
-- WHAT IT DOES
--   A player can enter, confirm or dispute a score for 48 hours after the
--   match. After that, a result that isn't confirmed stays unconfirmed, and
--   so never moves anyone's level. It applies to all three kinds of match:
--
--     a game            48 hours after it ends (start + its length, or 90
--                       minutes if no length was set)
--     a social night    48 hours after that match's round started
--     a tournament      48 hours after the later of the tournament's start
--                       and when the match was drawn (knockout rounds are
--                       drawn as earlier ones finish)
--
--   A. Safety check: stops, changing nothing, if the database isn't the shape
--      this was written for.
--   B. confirm_window_closed(): the rule, in one place (48 hours).
--   C. Games: a late scoresheet is refused (match_result_entries), and so is
--      a late switch of a result to confirmed (match_results).
--   D. Social nights: a late entry is refused (event_score_entries), and so
--      is a late switch of a court's score to confirmed (event_matches).
--   E. Tournaments: the same (tournament_score_entries, tournament_matches).
--
--   The refusal says why: "Too late to confirm this score..." The app shows
--   the same rule before anyone tries (src/lib/formats/confirm-window.ts).
--   Only players are held to it: the owner, working in the SQL editor, can
--   still put a result right by hand.
--
-- WHAT IT DOESN'T DO
--   Changes no existing row, result or level. Replaces no existing function:
--   it adds checks (triggers) that run before the existing ones write.
--   Results confirmed before it runs stay confirmed.
--
-- RUN ORDER: after 20261207130000_league_ladder_play_type.sql (it checks, and
-- stops if not). Idempotent: safe to run again from the top.
-- ════════════════════════════════════════════════════════════════════════════


-- ── A. Safety check ─────────────────────────────────────────────────────────
do $check$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'leagues' and column_name = 'play_type') then
    raise exception 'STOPPED, nothing changed: run 20261207130000_league_ladder_play_type.sql first. Send this message to Claude.';
  end if;
  if to_regclass('public.match_result_entries') is null or to_regclass('public.match_results') is null then
    raise exception 'STOPPED, nothing changed: the match results tables are missing. Send this message to Claude.';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'games' and column_name = 'duration_mins') then
    raise exception 'STOPPED, nothing changed: games.duration_mins is missing (20261105210000). Send this message to Claude.';
  end if;
  if to_regclass('public.event_score_entries') is null or to_regclass('public.tournament_score_entries') is null then
    raise exception 'STOPPED, nothing changed: run 20261207100000_competitive_formats.sql first. Send this message to Claude.';
  end if;
end;
$check$;


-- ── B. The rule ─────────────────────────────────────────────────────────────
create or replace function public.confirm_window_closed(p_match_at timestamptz)
returns boolean language sql stable as $$
  select p_match_at is not null and now() > p_match_at + interval '48 hours'
$$;

create or replace function public.too_late_to_confirm() returns void
language plpgsql as $$
begin
  raise exception 'Too late to confirm this score: scores can be confirmed for 48 hours after a match. It stays unconfirmed and doesn''t change anyone''s level.'
    using errcode = 'P0001';
end;
$$;


-- ── C. Games ────────────────────────────────────────────────────────────────
create or replace function public.game_match_end(p_game_id bigint)
returns timestamptz language sql stable security definer set search_path = public as $$
  select g.game_time + make_interval(mins => coalesce(g.duration_mins, 90)) from games g where g.id = p_game_id
$$;

create or replace function public.refuse_late_game_entry() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and confirm_window_closed(game_match_end((select r.game_id from match_results r where r.id = new.result_id))) then
    perform too_late_to_confirm();
  end if;
  return new;
end;
$$;
drop trigger if exists refuse_late_game_entry on public.match_result_entries;
create trigger refuse_late_game_entry before insert or update on public.match_result_entries
  for each row execute function public.refuse_late_game_entry();

create or replace function public.refuse_late_game_confirm() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'confirmed' and old.status is distinct from 'confirmed'
     and auth.uid() is not null and confirm_window_closed(game_match_end(new.game_id)) then
    perform too_late_to_confirm();
  end if;
  return new;
end;
$$;
drop trigger if exists refuse_late_game_confirm on public.match_results;
create trigger refuse_late_game_confirm before update on public.match_results
  for each row execute function public.refuse_late_game_confirm();


-- ── D. Social nights ────────────────────────────────────────────────────────
create or replace function public.event_match_at(p_match_id bigint)
returns timestamptz language sql stable security definer set search_path = public as $$
  select r.created_at from event_matches m
  join event_rounds r on r.event_id = m.event_id and r.round = m.round
  where m.id = p_match_id
$$;

create or replace function public.refuse_late_event_entry() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and confirm_window_closed(event_match_at(new.match_id)) then
    perform too_late_to_confirm();
  end if;
  return new;
end;
$$;
drop trigger if exists refuse_late_event_entry on public.event_score_entries;
create trigger refuse_late_event_entry before insert or update on public.event_score_entries
  for each row execute function public.refuse_late_event_entry();

create or replace function public.refuse_late_event_confirm() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.level_state = 'confirmed' and old.level_state is distinct from 'confirmed'
     and auth.uid() is not null and confirm_window_closed(event_match_at(new.id)) then
    perform too_late_to_confirm();
  end if;
  return new;
end;
$$;
drop trigger if exists refuse_late_event_confirm on public.event_matches;
create trigger refuse_late_event_confirm before update on public.event_matches
  for each row execute function public.refuse_late_event_confirm();


-- ── E. Tournaments ──────────────────────────────────────────────────────────
create or replace function public.tournament_match_at(p_match_id bigint)
returns timestamptz language sql stable security definer set search_path = public as $$
  select greatest(t.starts_at, m.created_at) from tournament_matches m
  join tournaments t on t.id = m.tournament_id
  where m.id = p_match_id
$$;

create or replace function public.refuse_late_tournament_entry() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and confirm_window_closed(tournament_match_at(new.match_id)) then
    perform too_late_to_confirm();
  end if;
  return new;
end;
$$;
drop trigger if exists refuse_late_tournament_entry on public.tournament_score_entries;
create trigger refuse_late_tournament_entry before insert or update on public.tournament_score_entries
  for each row execute function public.refuse_late_tournament_entry();

create or replace function public.refuse_late_tournament_confirm() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.level_state = 'confirmed' and old.level_state is distinct from 'confirmed'
     and auth.uid() is not null and confirm_window_closed(tournament_match_at(new.id)) then
    perform too_late_to_confirm();
  end if;
  return new;
end;
$$;
drop trigger if exists refuse_late_tournament_confirm on public.tournament_matches;
create trigger refuse_late_tournament_confirm before update on public.tournament_matches
  for each row execute function public.refuse_late_tournament_confirm();

-- Nobody calls these directly from the app.
revoke all on function public.confirm_window_closed(timestamptz) from public, anon;
revoke all on function public.too_late_to_confirm() from public, anon;
revoke all on function public.game_match_end(bigint) from public, anon;
revoke all on function public.event_match_at(bigint) from public, anon;
revoke all on function public.tournament_match_at(bigint) from public, anon;
grant execute on function public.confirm_window_closed(timestamptz) to authenticated;
grant execute on function public.too_late_to_confirm() to authenticated;
grant execute on function public.game_match_end(bigint) to authenticated;
grant execute on function public.event_match_at(bigint) to authenticated;
grant execute on function public.tournament_match_at(bigint) to authenticated;
