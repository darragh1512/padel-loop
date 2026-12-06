-- UNDO for 20261207110000_league_ladder_removals.sql
-- Takes away "remove a player from a league or ladder".
--
-- WHAT HAPPENS TO PEOPLE ALREADY REMOVED
--   Leagues: removed players are back in the league, and their cancelled or
--   walkover fixtures are ordinary fixtures again (still to play).
--   Ladders: removed players come back at the bottom of their ladder, in the
--   order they were removed. Challenges cancelled by a removal show as
--   declined (no winner recorded).
--   Notifications already sent stay.
--
-- Puts back league_results(), my_rung() and ladder_tidy() exactly as
-- 20261206130000 wrote them. Safe to run twice.

drop function if exists public.league_remove_player(bigint, uuid, text, text);
drop function if exists public.ladder_remove_player(bigint, uuid, text);
drop trigger if exists trg_ladder_challenge_rungs_active on public.ladder_challenges;
drop function if exists public.ladder_challenge_rungs_active();
drop function if exists public.removal_reason(text);

create or replace function public.league_results(p_league_id bigint)
returns table (fixture_id bigint, result_id bigint, team1_games integer, team2_games integer, confirmed_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  with fx as (
    select f.*, (l.starts_on + (f.week - 1) * 7)::timestamp at time zone 'Europe/Dublin' as week_starts
      from league_fixtures f join leagues l on l.id = f.league_id
     where f.league_id = p_league_id
  ), res as (
    select r.id, r.confirmed_at,
           (select sorted_uuids(array_agg(p.user_id)) from match_result_participants p where p.result_id = r.id and p.team = 1) as t1,
           (select sorted_uuids(array_agg(p.user_id)) from match_result_participants p where p.result_id = r.id and p.team = 2) as t2,
           coalesce((select sum(s.team1_games) from match_result_sets s where s.result_id = r.id), 0)::int as g1,
           coalesce((select sum(s.team2_games) from match_result_sets s where s.result_id = r.id), 0)::int as g2
      from match_results r
     where r.status = 'confirmed' and r.confirmed_at is not null
  )
  select distinct on (fx.id) fx.id, res.id,
         case when res.t1 = fx.team1 then res.g1 else res.g2 end,
         case when res.t1 = fx.team1 then res.g2 else res.g1 end,
         res.confirmed_at
    from fx join res
      on ((res.t1 = fx.team1 and res.t2 = fx.team2) or (res.t1 = fx.team2 and res.t2 = fx.team1))
     and res.confirmed_at >= fx.week_starts
   order by fx.id, res.confirmed_at;
$$;
revoke all on function public.league_results(bigint) from public;
grant execute on function public.league_results(bigint) to anon, authenticated;

create or replace function public.my_rung(p_ladder bigint) returns bigint
language sql stable security definer set search_path = public as $$
  select id from ladder_rungs where ladder_id = p_ladder and auth.uid() in (user_id, partner_id) limit 1
$$;
revoke all on function public.my_rung(bigint) from public, anon;
grant execute on function public.my_rung(bigint) to authenticated;

create or replace function public.ladder_tidy(p_ladder_id bigint)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.ladders;
  c public.ladder_challenges;
  r record;
  below public.ladder_rungs;
  moved integer := 0;
begin
  select * into l from ladders where id = p_ladder_id for update;
  if not found then return 0; end if;

  for c in select * from ladder_challenges where ladder_id = l.id and status = 'pending' and respond_by < now() loop
    perform ladder_challenger_wins(c.id);
    update ladder_challenges set status = 'expired', challenger_won = true where id = c.id;
    perform ladder_notify(c.challenger_id, 'ladder_result', format('Your challenge on %s wasn''t accepted in time, so you take the place.', l.name));
    moved := moved + 1;
  end loop;

  -- Inactive: no result for inactive_days, and nothing open. Bottom up.
  for r in
    select g.id, g.position from ladder_rungs g
     where g.ladder_id = l.id and g.last_active_at < now() - make_interval(days => l.inactive_days)
       and not exists (select 1 from ladder_challenges x where x.status in ('pending', 'accepted')
                         and g.id in (x.challenger_id, x.defender_id))
     order by g.position desc
  loop
    -- The nearest active rung below moves up above this one.
    select * into below from ladder_rungs g
     where g.ladder_id = l.id and g.position > (select position from ladder_rungs where id = r.id)
       and g.last_active_at >= now() - make_interval(days => l.inactive_days)
     order by g.position limit 1;
    if below.id is not null then
      perform ladder_climb(below.id, (select position from ladder_rungs where id = r.id));
      moved := moved + 1;
    end if;
    below := null;
  end loop;
  update ladder_rungs set last_active_at = now()
   where ladder_id = l.id and last_active_at < now() - make_interval(days => l.inactive_days);
  return moved;
end;
$$;
revoke all on function public.ladder_tidy(bigint) from public;
grant execute on function public.ladder_tidy(bigint) to anon, authenticated;

-- Ladders: removed rungs back at the bottom, then the columns go.
alter table public.ladder_rungs drop constraint if exists ladder_rungs_removed;
do $ladders$
declare
  r record;
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ladder_rungs' and column_name = 'removed_at') then
    for r in execute 'select id, ladder_id from public.ladder_rungs where removed_at is not null order by removed_at, id' loop
      execute 'update public.ladder_rungs set position = (select coalesce(max(position), 0) + 1 from public.ladder_rungs where ladder_id = $1) where id = $2'
        using r.ladder_id, r.id;
    end loop;
  end if;
end;
$ladders$;
alter table public.ladder_rungs alter column position set not null;
alter table public.ladder_rungs drop column if exists removed_at;
alter table public.ladder_rungs drop column if exists removed_reason;
update public.ladder_challenges set status = 'declined' where status = 'cancelled';
alter table public.ladder_challenges drop constraint if exists ladder_challenges_status;
alter table public.ladder_challenges add constraint ladder_challenges_status
  check (status in ('pending', 'accepted', 'declined', 'expired', 'played'));

-- Leagues: the columns go, so removed players and closed fixtures are back.
alter table public.league_fixtures drop constraint if exists league_fixtures_walkover;
alter table public.league_fixtures drop constraint if exists league_fixtures_status;
alter table public.league_fixtures drop column if exists status;
alter table public.league_fixtures drop column if exists walkover_winner;
alter table public.league_fixtures drop column if exists closed_reason;
alter table public.league_fixtures drop column if exists closed_at;
alter table public.league_entrants drop constraint if exists league_entrants_removed_reason;
alter table public.league_entrants drop column if exists removed_at;
alter table public.league_entrants drop column if exists removed_reason;
alter table public.league_entrants drop column if exists removed_by;
