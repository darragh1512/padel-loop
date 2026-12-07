// Checks 20261207130000_league_ladder_play_type.sql and
// 20261207140000_confirm_window.sql, and their undo files, in an in-memory
// Postgres (PGlite). Never touches the live database.
// Run: node tests/sql/confirm-window-check.mjs
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { baseSchema, readMigration, withoutFingerprintCheck, repoRoot, moderationStandIn } from "./base-schema.mjs";

const db = new PGlite();
const ex = (s) => db.exec(s);
const q = async (s, p) => (await db.query(s, p)).rows;
let passed = 0;
const check = async (name, fn) => {
  await fn();
  passed++;
  console.log("PASS", name);
};
const as = async (uid, fn) => {
  await ex(uid ? `set test.uid='${uid}'; set role authenticated` : `reset test.uid; set role anon`);
  try {
    return await fn();
  } finally {
    await ex(`reset role; reset test.uid`);
  }
};
const undo = (name) => fs.readFileSync(path.join(repoRoot, "supabase/undo", name), "utf8");

await ex(baseSchema);
await ex(moderationStandIn);
await ex(`
  create table groups (id bigserial primary key, name text not null, created_by uuid not null, created_at timestamptz not null default now());
  create table group_members (group_id bigint not null, user_id uuid not null, added_by uuid not null, joined_at timestamptz not null default now());
  create table match_result_sets (result_id bigint not null, set_number smallint not null, team1_games smallint not null, team2_games smallint not null);
  create table reports (id bigserial primary key, reporter_id uuid, status text not null default 'open', created_at timestamptz default now());
  -- Each player's scoresheet for a game (live since 20260809000000; the shape copied from it).
  create table match_result_entries (result_id bigint not null, user_id uuid not null, set_number smallint not null,
    team1_games smallint not null, team2_games smallint not null, created_at timestamptz not null default now(),
    primary key (result_id, user_id, set_number));
  grant all on all tables in schema public to anon, authenticated;
  grant all on all sequences in schema public to anon, authenticated;
`);
for (const f of [
  "20260812000000_ratings.sql",
  "20261106200000_rating_change.sql",
  "20261129120000_unrated_results.sql",
  "20261110120000_protect_profile_columns.sql",
  "20261206100000_levels_0_to_7.sql",
  "20261206110000_venues.sql",
  "20261206120000_social_events.sql",
  "20261206130000_leagues_ladders.sql",
  "20261206140000_corporate_enquiries.sql",
  "20261206150000_founders_area.sql",
  "20261206160000_tournaments.sql",
  "20261207100000_competitive_formats.sql",
  "20261207110000_league_ladder_removals.sql",
]) await ex(withoutFingerprintCheck(readMigration(f)));

const PLAY = "20261207130000_league_ladder_play_type.sql";
const WINDOW = "20261207140000_confirm_window.sql";

// ── Leagues and ladders: Friendly or Competitive ──
await check("play type: stops, changing nothing, if corporate nights haven't been added", async () => {
  await assert.rejects(ex(readMigration(PLAY)), /STOPPED, nothing changed: run 20261207120000/);
  const [c] = await q(`select count(*)::int n from information_schema.columns where table_name = 'leagues' and column_name = 'play_type'`);
  assert.equal(c.n, 0);
});
await check("confirm window: stops, changing nothing, if the play type change hasn't run", async () => {
  await assert.rejects(ex(readMigration(WINDOW)), /STOPPED, nothing changed: run 20261207130000/);
  const [c] = await q(`select count(*)::int n from pg_trigger where tgname like 'refuse_late%'`);
  assert.equal(c.n, 0);
});

// A league from before the change, to show it keeps its look.
const U = (n) => `70000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
for (let i = 1; i <= 6; i++) await q(`insert into profiles (id, name, skill_level) values ($1, $2, 'Intermediate')`, [U(i), `P${i}`]);
await q(`insert into leagues (name, organiser_id, mode, starts_on, weeks) values ('Old League', $1, 'pairs', current_date, 4)`, [U(1)]);

// Supabase storage, cut down to what the corporate nights change touches.
await ex(`
  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
`);
await ex(readMigration("20261207120000_corporate_events.sql"));
await ex(readMigration(PLAY));
await ex(readMigration(PLAY)); // twice is safe

await check("existing leagues and ladders stay Competitive, as they've always shown", async () => {
  const [l] = await q(`select play_type from leagues where name = 'Old League'`);
  assert.equal(l.play_type, "competitive");
});
await check("a new league or ladder can be Friendly or Competitive, nothing else", async () => {
  await q(`insert into leagues (name, organiser_id, mode, starts_on, weeks, play_type) values ('Friendly League', $1, 'pairs', current_date, 4, 'friendly')`, [U(1)]);
  await q(`insert into ladders (name, organiser_id, mode, play_type) values ('Friendly Ladder', $1, 'individual', 'friendly')`, [U(1)]);
  const rows = await q(`select play_type from leagues where name = 'Friendly League' union all select play_type from ladders where name = 'Friendly Ladder'`);
  assert.deepEqual(rows.map((r) => r.play_type), ["friendly", "friendly"]);
  await assert.rejects(q(`insert into ladders (name, organiser_id, mode, play_type) values ('X', $1, 'individual', 'serious')`, [U(1)]), /ladders_play_type/);
});

// ── The 48-hour window ──
await ex(readMigration(WINDOW));
await ex(readMigration(WINDOW)); // twice is safe

let gid = 0;
async function gameWithResult(hoursAgo, durationMins = 90) {
  gid++;
  await q(`insert into games (id, venue, location, game_time, skill_level, created_by, duration_mins) values ($1, 'Club', 'Area', now() - ($2::float8 * interval '1 hour'), 'Intermediate', $3, $4)`, [gid, hoursAgo, U(1), durationMins]);
  const [{ id }] = await q(`insert into match_results (game_id, submitted_by) values ($1, $2) returning id`, [gid, U(1)]);
  for (const [u, team] of [[U(1), 1], [U(2), 1], [U(3), 2], [U(4), 2]]) await q(`insert into match_result_participants (result_id, user_id, team) values ($1, $2, $3)`, [id, u, team]);
  return id;
}
const entry = (uid, rid) => as(uid, () => q(`insert into match_result_entries (result_id, user_id, set_number, team1_games, team2_games) values ($1, $2, 1, 6, 4)`, [rid, uid]));

await check("a game: a scoresheet 47 hours after it ended is accepted", async () => {
  const rid = await gameWithResult(47 + 1.5);
  await entry(U(2), rid);
});
await check("a game: a scoresheet 49 hours after it ended is refused, saying why", async () => {
  const rid = await gameWithResult(49 + 1.5);
  await assert.rejects(entry(U(2), rid), /Too late to confirm this score: scores can be confirmed for 48 hours after a match/);
  const [{ n }] = await q(`select count(*)::int n from match_result_entries where result_id = $1`, [rid]);
  assert.equal(n, 0);
});
await check("a game with no length set counts 90 minutes from its start", async () => {
  const rid = await gameWithResult(48 + 1, null); // started 49 h ago: ended 47.5 h ago
  await entry(U(3), rid);
});
await check("a game: a late switch to confirmed is refused, so the result stays unconfirmed", async () => {
  const rid = await gameWithResult(60);
  await assert.rejects(as(U(1), () => q(`update match_results set status = 'confirmed', winning_team = 1, confirmed_at = now() where id = $1`, [rid])), /Too late/);
  const [r] = await q(`select status from match_results where id = $1`, [rid]);
  assert.equal(r.status, "pending");
});
await check("the owner, in the SQL editor (no signed-in player), can still put a result right by hand", async () => {
  const rid = await gameWithResult(100);
  await q(`insert into match_result_entries (result_id, user_id, set_number, team1_games, team2_games) values ($1, $2, 1, 6, 4)`, [rid, U(4)]);
  await q(`update match_results set status = 'confirmed', winning_team = 1, confirmed_at = now() where id = $1`, [rid]);
});

// Social nights: the round's start is the match's time.
for (let i = 1; i <= 4; i++) await q(`update profiles set level = 3.5, level_source = 'questionnaire', level_matches = 0 where id = $1`, [U(i)]);
const level = async (u) => Number((await q(`select level from profiles where id = $1`, [u]))[0].level);
async function competitiveCourt() {
  const [{ id }] = await as(U(5), () =>
    q(`insert into events (format, title, organiser_id, venue_name, starts_at, courts, max_players, scoring, points_per_match, play_type)
       values ('americano', 'Night', $1, 'House of Padel', now(), 1, 8, 'points', 24, 'competitive') returning id`, [U(5)]));
  const ids = [];
  for (let i = 1; i <= 4; i++) {
    const [{ id: pid }] = await as(U(5), () => q(`insert into event_players (event_id, user_id, name) values ($1, $2, $3) returning id`, [id, U(i), `P${i}`]));
    ids.push(pid);
  }
  await as(U(5), () => q(`select start_event_round($1, 1, $2::jsonb, '{}'::bigint[])`, [id, JSON.stringify([{ court: 1, team1: [ids[0], ids[1]], team2: [ids[2], ids[3]] }])]));
  const [m] = await q(`select * from event_matches where event_id = $1`, [id]);
  await as(U(5), () => q(`select enter_event_score($1, 15, 9)`, [m.id]));
  return { event: id, match: m.id };
}
await check("a social night: confirming within 48 hours works and moves levels", async () => {
  const c = await competitiveCourt();
  const before = await level(U(1));
  for (let i = 1; i <= 4; i++) await as(U(i), () => q(`select event_confirm_score($1, 15, 9)`, [c.match]));
  const [m] = await q(`select level_state from event_matches where id = $1`, [c.match]);
  assert.equal(m.level_state, "confirmed");
  assert.notEqual(await level(U(1)), before);
});
await check("a social night: 49 hours after the round started, confirming is refused and no level moves", async () => {
  const c = await competitiveCourt();
  for (let i = 1; i <= 3; i++) await as(U(i), () => q(`select event_confirm_score($1, 15, 9)`, [c.match]));
  await q(`update event_rounds set created_at = now() - interval '49 hours' where event_id = $1`, [c.event]);
  const levels = await Promise.all([1, 2, 3, 4].map((i) => level(U(i))));
  await assert.rejects(as(U(4), () => q(`select event_confirm_score($1, 15, 9)`, [c.match])), /Too late to confirm/);
  const [m] = await q(`select level_state from event_matches where id = $1`, [c.match]);
  assert.equal(m.level_state, "waiting");
  assert.deepEqual(await Promise.all([1, 2, 3, 4].map((i) => level(U(i)))), levels);
});

// Tournaments: the later of its start and the match's draw.
async function competitiveFinal(startHoursAgo, drawnHoursAgo) {
  const [{ id }] = await as(U(5), () =>
    q(`insert into tournaments (name, organiser_id, venue_name, starts_at, format, max_pairs, play_type)
       values ('Cup', $1, 'House of Padel', now() - ($2::float8 * interval '1 hour'), 'knockout', 4, 'competitive') returning id`, [U(5), startHoursAgo]));
  const entries = [];
  for (const [u, p] of [[U(1), U(2)], [U(3), U(4)]]) {
    const [{ id: eid }] = await as(u, () => q(`insert into tournament_entries (tournament_id, user_id, partner_id, name) values ($1, $2, $3, 'Pair') returning id`, [id, u, p]));
    entries.push(eid);
  }
  await as(U(5), () => q(`select tournament_save_draw($1, 'knockout', $2::jsonb)`, [id, JSON.stringify([{ slot: 0, a: entries[0], b: entries[1] }])]));
  const [m] = await q(`select id from tournament_matches where tournament_id = $1`, [id]);
  await q(`update tournament_matches set created_at = now() - ($2::float8 * interval '1 hour') where id = $1`, [m.id, drawnHoursAgo]);
  return m.id;
}
await check("a tournament: a final played this afternoon can be confirmed", async () => {
  const m = await competitiveFinal(5, 30); // drawn yesterday, started 5 h ago: 5 h counts
  await as(U(1), () => q(`select tournament_score($1, 6, 4)`, [m]));
  for (let i = 2; i <= 4; i++) await as(U(i), () => q(`select tournament_confirm_score($1, 6, 4)`, [m]));
  const [r] = await q(`select level_state from tournament_matches where id = $1`, [m]);
  assert.equal(r.level_state, "confirmed");
});
await check("a tournament: three days on, the last confirmation is refused", async () => {
  const m = await competitiveFinal(72, 80);
  await assert.rejects(as(U(1), () => q(`select tournament_score($1, 6, 4)`, [m])).then(() => as(U(2), () => q(`select tournament_confirm_score($1, 6, 4)`, [m]))), /Too late to confirm/);
});

await check("players can't call the helpers to dodge or test the rule", async () => {
  await assert.rejects(as(null, () => q(`select confirm_window_closed(now())`)), /permission denied/);
});

// ── Undo, both files, newest first ──
await ex(undo("20261207140000_confirm_window.undo.sql"));
await ex(undo("20261207140000_confirm_window.undo.sql")); // twice is safe
await check("undo: the 48-hour checks are gone; a late scoresheet is accepted again", async () => {
  const [c] = await q(`select count(*)::int n from pg_trigger where tgname like 'refuse_late%'`);
  assert.equal(c.n, 0);
  const rid = await gameWithResult(200);
  await entry(U(2), rid);
});
await ex(undo("20261207130000_league_ladder_play_type.undo.sql"));
await ex(undo("20261207130000_league_ladder_play_type.undo.sql"));
await check("undo: play_type is gone; every league and ladder is still there", async () => {
  const [c] = await q(`select count(*)::int n from information_schema.columns where table_name in ('leagues', 'ladders') and column_name = 'play_type'`);
  assert.equal(c.n, 0);
  const [{ n }] = await q(`select (select count(*) from leagues) + (select count(*) from ladders) n`);
  assert.equal(Number(n), 3);
});

console.log(`\n${passed} checks passed`);
