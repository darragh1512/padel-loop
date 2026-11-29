-- Push notifications: the database side.
--
-- Real lock-screen alerts on iPhone. The app already shows notifications inside
-- the app (the bell); this adds four kinds the owner asked for and queues every
-- alert so it can also be pushed to the player's iPhone:
--   • a game starting soon (a reminder about two hours before),
--   • someone joining your game (to the organiser),
--   • a new chat message (to everyone else in that chat),
--   • a match result being confirmed (to everyone who played).
-- Existing in-app notifications (game full, someone left, waitlist, removed,
-- weekly game) are pushed too.
--
-- How:
--   b) device_tokens: which iPhones belong to which player. Each player only
--      sees and changes their own, through two functions.
--   c) push_outbox: alerts waiting to be pushed. Nobody but the server reads it.
--   d) Every new in-app notification is queued for pushing as well.
--   e) New in-app notifications: someone joined your game, and result confirmed.
--   f) Chat messages are queued for pushing (not added to the bell, which would
--      flood it).
--   g) Game reminders, made every 15 minutes by the scheduler that already
--      rolls weekly games forward.
--
-- Sending happens outside the database: Supabase calls the app's /api/push/send
-- address whenever a row lands in push_outbox (a "Database Webhook", set up in
-- the dashboard; see docs/push-notifications-setup.md). Until Apple's keys are
-- added, nothing is sent and the in-app bell works exactly as before.
--
-- Nothing existing is edited: no existing function is replaced and no row
-- changes. Re-running is safe.
--
-- Run order: any time. PRE-FLIGHT: pg_cron must be enabled (it already is, for
-- weekly games). Safe before or after the app deploy.

-- ── a) stop if what this file needs isn't there ─────────────────────────────
do $check$
declare
  t text;
begin
  foreach t in array array['notifications', 'messages', 'games', 'game_players', 'group_members',
                           'groups', 'match_results', 'match_result_participants', 'profiles', 'blocks']
  loop
    if to_regclass('public.' || t) is null then
      raise exception 'STOPPED, nothing changed: table % does not exist. Send this message to Claude.', t;
    end if;
  end loop;
  -- A rule limiting which kinds of notification exist would refuse the new
  -- kinds, so check first.
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.notifications'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%type%'
  ) then
    raise exception 'STOPPED, nothing changed: notifications has a rule limiting its types. Send this message to Claude.';
  end if;
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise exception 'STOPPED, nothing changed: pg_cron is not enabled. Send this message to Claude.';
  end if;
end;
$check$;

-- ── b) players' iPhones ─────────────────────────────────────────────────────
create table if not exists public.device_tokens (
  token        text        primary key,
  user_id      uuid        not null,
  platform     text        not null default 'ios',
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint device_tokens_platform_chk check (platform in ('ios', 'android'))
);
create index if not exists device_tokens_user_idx on public.device_tokens (user_id);

alter table public.device_tokens enable row level security;
drop policy if exists "See your own devices" on public.device_tokens;
create policy "See your own devices"
  on public.device_tokens for select to authenticated
  using (user_id = auth.uid());
-- No write policies: the two functions below do it, so a phone passed to
-- someone else moves to their account instead of alerting the old owner.

create or replace function public.register_device_token(p_token text, p_platform text default 'ios')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Please log in again.';
  end if;
  if p_token is null or char_length(p_token) not between 10 and 400 then
    raise exception 'That device code isn’t valid.';
  end if;
  insert into device_tokens (token, user_id, platform)
  values (p_token, auth.uid(), coalesce(p_platform, 'ios'))
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, last_seen_at = now();
end;
$$;

create or replace function public.unregister_device_token(p_token text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from device_tokens where token = p_token and user_id = auth.uid();
end;
$$;

revoke all on function public.register_device_token(text, text) from public, anon;
revoke all on function public.unregister_device_token(text) from public, anon;
grant execute on function public.register_device_token(text, text) to authenticated;
grant execute on function public.unregister_device_token(text) to authenticated;

-- ── c) alerts waiting to be pushed ──────────────────────────────────────────
create table if not exists public.push_outbox (
  id         bigint generated always as identity primary key,
  user_id    uuid        not null,
  kind       text        not null,
  title      text        not null,
  body       text        not null,
  url        text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  attempts   int         not null default 0,
  last_error text
);
create index if not exists push_outbox_unsent_idx on public.push_outbox (created_at) where sent_at is null;
alter table public.push_outbox enable row level security;
-- No policies at all: only the server (with the service key) reads or marks it.

-- Old rows are cleared after a week so the table stays small.
create or replace function public.queue_push(p_user uuid, p_kind text, p_title text, p_body text, p_url text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user is null then
    return;
  end if;
  -- Only players with an iPhone registered: nobody else could receive it.
  if not exists (select 1 from device_tokens where user_id = p_user) then
    return;
  end if;
  insert into push_outbox (user_id, kind, title, body, url)
  values (p_user, p_kind, left(p_title, 120), left(p_body, 240), p_url);
end;
$$;
revoke all on function public.queue_push(uuid, text, text, text, text) from public, anon, authenticated;

-- ── d) every in-app notification is pushed too ──────────────────────────────
create or replace function public.push_on_notification()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_title text;
begin
  v_title := case new.type
    when 'game_reminder'          then 'Game soon'
    when 'player_joined'          then 'New player'
    when 'result_confirmed'       then 'Result confirmed'
    when 'game_full'              then 'Your game is full'
    when 'player_left'            then 'A spot opened'
    when 'waitlist_promoted'      then 'You’re in'
    when 'removed_from_game'      then 'Game update'
    when 'recurring_game_created' then 'Weekly game'
    when 'group_game_proposed'    then 'New group game'
    else 'Padel Loop'
  end;
  begin
    perform public.queue_push(new.user_id, new.type, v_title, coalesce(new.message, ''),
                              case when new.game_id is null then '/notifications' else '/games/' || new.game_id end);
  exception when others then
    raise warning 'push_on_notification: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.push_on_notification() from public, anon, authenticated;

drop trigger if exists trg_push_on_notification on public.notifications;
create trigger trg_push_on_notification
  after insert on public.notifications
  for each row execute function public.push_on_notification();

-- ── e) new in-app notifications ─────────────────────────────────────────────
-- Someone joined your game. Only when a player joins by themselves: weekly
-- games carrying their players forward and the waitlist moving someone in run
-- as the database itself, and already send their own notices.
create or replace function public.notify_player_joined()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  g    record;
  who  text;
begin
  if new.user_id is distinct from auth.uid() then
    return new;
  end if;
  select id, venue, created_by into g from games where id = new.game_id;
  if not found or g.created_by is null or g.created_by = new.user_id then
    return new;
  end if;
  select coalesce(nullif(btrim(name), ''), 'A player') into who from profiles where id = new.user_id;
  -- A notice must never stop the join itself.
  begin
    insert into notifications (user_id, game_id, type, message)
    values (g.created_by, g.id, 'player_joined',
            coalesce(who, 'A player') || ' joined your game at ' || coalesce(g.venue, 'the club') || '.');
  exception when others then
    raise warning 'notify_player_joined: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.notify_player_joined() from public, anon, authenticated;

drop trigger if exists trg_notify_player_joined on public.game_players;
create trigger trg_notify_player_joined
  after insert on public.game_players
  for each row execute function public.notify_player_joined();

-- A result was confirmed: everyone who played hears.
create or replace function public.notify_result_confirmed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_venue text;
begin
  select venue into v_venue from games where id = new.game_id;
  -- A notice must never stop the result being confirmed.
  begin
    insert into notifications (user_id, game_id, type, message)
    select mrp.user_id, new.game_id, 'result_confirmed',
           'Your result at ' || coalesce(v_venue, 'the club') || ' is confirmed. Tap to see the score.'
    from match_result_participants mrp
    where mrp.result_id = new.id;
  exception when others then
    raise warning 'notify_result_confirmed: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.notify_result_confirmed() from public, anon, authenticated;

drop trigger if exists trg_notify_result_confirmed on public.match_results;
create trigger trg_notify_result_confirmed
  after update on public.match_results
  for each row
  when (new.status = 'confirmed' and old.status is distinct from 'confirmed')
  execute function public.notify_result_confirmed();

-- ── f) chat messages ────────────────────────────────────────────────────────
-- Pushed to everyone else in the chat, except anyone who has blocked the sender.
create or replace function public.push_on_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_sender text;
  v_title  text;
  v_url    text;
  r        record;
begin
  -- Wrapped so a push problem can never stop the message being sent.
  begin
  select coalesce(nullif(btrim(name), ''), 'A player') into v_sender from profiles where id = new.user_id;
  v_sender := coalesce(v_sender, 'A player');

  if new.game_id is not null then
    select v_sender || ' · ' || coalesce(venue, 'Game chat') into v_title from games where id = new.game_id;
    v_url := '/games/' || new.game_id || '/chat';
    for r in
      select gp.user_id from game_players gp where gp.game_id = new.game_id
      union
      select g.created_by from games g where g.id = new.game_id and g.created_by is not null
    loop
      if r.user_id <> new.user_id
         and not exists (select 1 from blocks b where b.blocker_id = r.user_id and b.blocked_id = new.user_id) then
        perform public.queue_push(r.user_id, 'chat_message', coalesce(v_title, v_sender), new.body, v_url);
      end if;
    end loop;
  elsif new.group_id is not null then
    select v_sender || ' · ' || coalesce(name, 'Group') into v_title from groups where id = new.group_id;
    v_url := '/groups/' || new.group_id || '/chat';
    for r in select gm.user_id from group_members gm where gm.group_id = new.group_id loop
      if r.user_id <> new.user_id
         and not exists (select 1 from blocks b where b.blocker_id = r.user_id and b.blocked_id = new.user_id) then
        perform public.queue_push(r.user_id, 'chat_message', coalesce(v_title, v_sender), new.body, v_url);
      end if;
    end loop;
  end if;
  exception when others then
    raise warning 'push_on_message: %', sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.push_on_message() from public, anon, authenticated;

drop trigger if exists trg_push_on_message on public.messages;
create trigger trg_push_on_message
  after insert on public.messages
  for each row execute function public.push_on_message();

-- ── g) game reminders ───────────────────────────────────────────────────────
-- About two hours before a game, everyone in it gets a reminder, once.
create table if not exists public.game_reminders_sent (
  game_id bigint primary key,
  sent_at timestamptz not null default now()
);
alter table public.game_reminders_sent enable row level security;
-- No policies: the scheduler alone uses it.

create or replace function public.send_game_reminders()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  g       record;
  v_count int := 0;
begin
  for g in
    select id, venue, game_time from games
    where coalesce(lower(btrim(status)), 'active') <> 'cancelled'
      and game_time > now() + interval '1 hour 45 minutes'
      and game_time <= now() + interval '2 hours'
      and not exists (select 1 from game_reminders_sent s where s.game_id = games.id)
  loop
    insert into game_reminders_sent (game_id) values (g.id) on conflict do nothing;
    insert into notifications (user_id, game_id, type, message)
    select gp.user_id, g.id, 'game_reminder',
           'Your game at ' || coalesce(g.venue, 'the club') || ' starts at '
             || to_char(g.game_time at time zone 'Europe/Dublin', 'HH24:MI') || '.'
    from game_players gp where gp.game_id = g.id;
    v_count := v_count + 1;
  end loop;
  -- Tidy up: sent alerts older than a week, and reminders for long-gone games.
  delete from push_outbox where created_at < now() - interval '7 days';
  delete from game_reminders_sent where sent_at < now() - interval '30 days';
  return v_count;
end;
$$;
revoke all on function public.send_game_reminders() from public, anon, authenticated;

-- Every 15 minutes. Replaces any earlier schedule with the same name.
select cron.unschedule(jobid) from cron.job where jobname = 'padel-loop-game-reminders';
select cron.schedule('padel-loop-game-reminders', '*/15 * * * *', 'select public.send_game_reminders()');
