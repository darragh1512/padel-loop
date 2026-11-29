-- Security fixes from the 29 November security check. Run this FIRST.
--
-- 1) Player profiles could be read by people who aren't signed in. Anyone with
--    the app's public key (every visitor's browser has it) could list every
--    player's name, level, club, bio and rating. Now only signed-in players can
--    read profiles, as the Privacy Policy says. Signed-out visitors opening a
--    shared game link see "Player" instead of names, as designed in
--    20260912000000_public_game_read.sql; the game itself, its time, club and
--    spots left still show. (The app re-reads names with the player's sign-in
--    once they're signed in, so signed-in players still see names everywhere.)
--
-- 2) An organiser could delete any game they created directly, which would
--    also wipe that game's confirmed results from the other players' history.
--    The app never does this: it only deletes CANCELLED games with no result,
--    through delete_cancelled_game(), which keeps working. The direct rule is
--    removed.
--
-- 3) Connections: the person on the receiving end could edit a connection,
--    including changing who it appears to come from. The app never edits a
--    connection (it only adds and removes them), so the edit rule is removed.
--
-- Nothing else changes, and no rows change. Re-running is safe.
--
-- Run order: FIRST, before every other pending change. No pre-flight.
-- Safe to run before the new app version is live: until then, signed-in
-- players see "Player" in the list on a game's own page (everywhere else still
-- shows names) until the app update goes out.

-- ── a) stop if live isn't what this file expects ────────────────────────────
do $check$
begin
  if not exists (select 1 from pg_policy where polrelid = 'public.profiles'::regclass and polname = 'Anyone can read profiles')
     and not exists (select 1 from pg_policy where polrelid = 'public.profiles'::regclass and polname = 'Signed-in players can read profiles') then
    raise exception 'STOPPED, nothing changed: the profiles read rule is not what this file expects. Send this message to Claude.';
  end if;
  if exists (select 1 from pg_policy where polrelid = 'public.profiles'::regclass and polcmd = 'r'
             and polname not in ('Anyone can read profiles', 'Signed-in players can read profiles')) then
    raise exception 'STOPPED, nothing changed: profiles has another read rule this file does not know about. Send this message to Claude.';
  end if;
  if to_regprocedure('public.delete_cancelled_game(bigint)') is null then
    raise exception 'STOPPED, nothing changed: delete_cancelled_game is missing, so organisers would have no way to delete a cancelled game. Send this message to Claude.';
  end if;
end;
$check$;

-- ── b) profiles: signed-in players only ─────────────────────────────────────
drop policy if exists "Anyone can read profiles" on public.profiles;
drop policy if exists "Signed-in players can read profiles" on public.profiles;
create policy "Signed-in players can read profiles"
  on public.profiles for select to authenticated
  using (true);

-- ── c) games: no direct deleting ────────────────────────────────────────────
drop policy if exists "Creators can delete their own games" on public.games;

-- ── d) connections: no editing ──────────────────────────────────────────────
drop policy if exists "Respond to connection" on public.connections;
