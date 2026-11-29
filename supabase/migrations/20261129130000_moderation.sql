-- Moderation tools: an admin can remove a reported message and suspend a player.
--
-- Apple requires apps where people talk to each other to let users report and
-- block (Padel Loop already does), AND to let the people running the app act on
-- a report quickly: take the content down and stop the person responsible. Until
-- now the only way was editing rows by hand in the Supabase dashboard. This adds
-- two buttons' worth of database for the Reports page.
--
-- How:
--   b) suspensions: one row per suspended player. Admins read every row; a
--      player can read only their own, so the app can tell them. Nobody writes
--      to it directly.
--   c) admin_remove_message, admin_suspend_player and admin_unsuspend_player:
--      only work for an admin (public.is_admin()).
--   d) A suspended player can still sign in, read, leave games and delete their
--      account, but can't post messages, create or join games, queue for a game,
--      connect with anyone, create a group, or edit their profile. Checked by the
--      database on every one of those writes, so it can't be skipped. The
--      database's own jobs (weekly games rolling forward, the waitlist) are not
--      affected.
--
-- Nothing existing is edited: no existing function or rule is replaced, and no
-- row changes. Re-running is safe.
--
-- Run order: any time; independent of 20261129120000_unrated_results.sql. No
-- pre-flight. Safe before or after the app deploy: until this runs, the Reports
-- page says the moderation tools aren't switched on.

-- ── a) stop if what this file needs isn't there ─────────────────────────────
do $check$
declare
  t text;
begin
  foreach t in array array['messages', 'games', 'game_players', 'game_waitlist',
                           'connections', 'groups', 'profiles', 'reports']
  loop
    if to_regclass('public.' || t) is null then
      raise exception 'STOPPED, nothing changed: table % does not exist. Send this message to Claude.', t;
    end if;
  end loop;
  if to_regprocedure('public.is_admin()') is null then
    raise exception 'STOPPED, nothing changed: is_admin() does not exist. Send this message to Claude.';
  end if;
end;
$check$;

-- ── b) who is suspended ─────────────────────────────────────────────────────
create table if not exists public.suspensions (
  user_id    uuid        primary key,
  reason     text,
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint suspensions_reason_len check (reason is null or char_length(reason) <= 500)
);

alter table public.suspensions enable row level security;

drop policy if exists "Admins read suspensions" on public.suspensions;
create policy "Admins read suspensions"
  on public.suspensions for select to authenticated
  using (public.is_admin());

drop policy if exists "Players see their own suspension" on public.suspensions;
create policy "Players see their own suspension"
  on public.suspensions for select to authenticated
  using (user_id = auth.uid());
-- No insert, update or delete policies: only the functions below write here.

-- ── c) the admin actions ────────────────────────────────────────────────────
create or replace function public.admin_remove_message(p_message_id bigint)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can remove messages.' using errcode = '42501';
  end if;
  -- The report keeps its own copy of the text, so the evidence survives.
  delete from messages where id = p_message_id;
end;
$$;

create or replace function public.admin_suspend_player(p_user_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can suspend a player.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You can’t suspend yourself.';
  end if;
  insert into suspensions (user_id, reason, created_by)
  values (p_user_id, nullif(btrim(p_reason), ''), auth.uid())
  on conflict (user_id) do update
    set reason = excluded.reason, created_by = excluded.created_by, created_at = now();
end;
$$;

create or replace function public.admin_unsuspend_player(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can lift a suspension.' using errcode = '42501';
  end if;
  delete from suspensions where user_id = p_user_id;
end;
$$;

revoke all on function public.admin_remove_message(bigint) from public, anon;
revoke all on function public.admin_suspend_player(uuid, text) from public, anon;
revoke all on function public.admin_unsuspend_player(uuid) from public, anon;
grant execute on function public.admin_remove_message(bigint) to authenticated;
grant execute on function public.admin_suspend_player(uuid, text) to authenticated;
grant execute on function public.admin_unsuspend_player(uuid) to authenticated;

-- ── d) a suspended player can't post, join or edit ──────────────────────────
-- Not SECURITY DEFINER on purpose (same idea as protect_profile_columns): a
-- player's own request runs as authenticated, while the database's own
-- functions run as their owner and pass straight through.
create or replace function public.refuse_if_suspended()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon')
     and exists (select 1 from public.suspensions where user_id = auth.uid()) then
    raise exception 'Your account is suspended. Contact Padel Loop support if you think this is a mistake.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.refuse_if_suspended() from public, anon, authenticated;

drop trigger if exists trg_refuse_if_suspended on public.messages;
create trigger trg_refuse_if_suspended before insert on public.messages
  for each row execute function public.refuse_if_suspended();

drop trigger if exists trg_refuse_if_suspended on public.games;
create trigger trg_refuse_if_suspended before insert on public.games
  for each row execute function public.refuse_if_suspended();

drop trigger if exists trg_refuse_if_suspended on public.game_players;
create trigger trg_refuse_if_suspended before insert on public.game_players
  for each row execute function public.refuse_if_suspended();

drop trigger if exists trg_refuse_if_suspended on public.game_waitlist;
create trigger trg_refuse_if_suspended before insert on public.game_waitlist
  for each row execute function public.refuse_if_suspended();

drop trigger if exists trg_refuse_if_suspended on public.connections;
create trigger trg_refuse_if_suspended before insert on public.connections
  for each row execute function public.refuse_if_suspended();

drop trigger if exists trg_refuse_if_suspended on public.groups;
create trigger trg_refuse_if_suspended before insert on public.groups
  for each row execute function public.refuse_if_suspended();

drop trigger if exists trg_refuse_if_suspended on public.profiles;
create trigger trg_refuse_if_suspended before update on public.profiles
  for each row execute function public.refuse_if_suspended();
