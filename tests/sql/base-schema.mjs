// A small stand-in for the live database's shape, for testing migrations in
// an in-memory Postgres (PGlite). Column names and types copy the live schema
// (from the 29 November backup's schema file, no player data). Tables the
// tests don't need are left out.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const readMigration = (name) => fs.readFileSync(path.join(repo, "supabase/migrations", name), "utf8");

export const baseSchema = `
create role authenticated; create role anon; create schema auth;
create table auth.users (id uuid primary key, email text, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;

create table profiles (id uuid primary key, name text, skill_level text, home_area text, created_at timestamptz not null default now(),
  avatar_url text, home_club text, bio text, rating integer, is_admin boolean not null default false, onboarded_at timestamptz);
create table games (id bigserial primary key, venue text not null, location text not null, game_time timestamptz not null,
  skill_level text not null, max_players integer not null default 4, current_players integer not null default 1,
  created_at timestamptz not null default now(), created_by uuid, status text not null default 'active',
  creator_notified boolean not null default false, group_id bigint, recurs_weekly boolean not null default false,
  series_id bigint, price_per_player numeric(6,2), is_manually_closed boolean not null default false,
  duration_mins integer, court_number text, guest_count integer not null default 0);
create table game_players (game_id bigint, user_id uuid);
create table match_results (id bigserial primary key, game_id bigint not null unique, submitted_by uuid not null,
  status text not null default 'pending' check (status in ('pending','confirmed','disputed')),
  winning_team smallint check (winning_team in (1,2)), created_at timestamptz not null default now(), confirmed_at timestamptz);
create table match_result_participants (result_id bigint not null, user_id uuid not null, team smallint not null check (team in (1,2)),
  confirmation text not null default 'pending', created_at timestamptz not null default now(), attended boolean);
create table app_meta (key text primary key, done_at timestamptz not null default now());
create table notifications (id bigserial primary key, user_id uuid, game_id bigint, type text, message text, read boolean default false, created_at timestamptz default now());
grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
`;

// Some older files start with a check that compares a function with the live
// copy's fingerprint, which a test copy can't match. Tests drop that one block.
export const withoutFingerprintCheck = (sql) => sql.replace(/do \$check\$[\s\S]*?\$check\$;/, "");

export const repoRoot = repo;

// The moderation pieces (applied on live 29 November) that newer files rely
// on: the suspensions table and the trigger that refuses suspended players.
export const moderationStandIn = `
create table if not exists suspensions (user_id uuid primary key, reason text, created_by uuid, created_at timestamptz not null default now());
create or replace function public.refuse_if_suspended() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and exists (select 1 from public.suspensions where user_id = auth.uid()) then
    raise exception 'Your account is suspended. Contact Padel Loop support if you think this is a mistake.' using errcode = '42501';
  end if;
  return new;
end; $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_admin from profiles p where p.id = auth.uid()), false) $$;
`;
