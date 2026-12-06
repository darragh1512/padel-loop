// Checks 20261207100000_competitive_formats.sql and its undo in an in-memory
// Postgres (PGlite). Never touches the live database.
// Run: node tests/sql/competitive-check.mjs
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { baseSchema, readMigration, withoutFingerprintCheck, repoRoot, moderationStandIn } from "./base-schema.mjs";
import { applyMatch } from "../../src/lib/level.ts";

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

await ex(baseSchema);
await ex(moderationStandIn);
await ex(`
  create table groups (id bigserial primary key, name text not null, created_by uuid not null, created_at timestamptz not null default now());
  create table group_members (group_id bigint not null, user_id uuid not null, added_by uuid not null, joined_at timestamptz not null default now());
  create table match_result_sets (result_id bigint not null, set_number smallint not null, team1_games smallint not null, team2_games smallint not null);
  create table reports (id bigserial primary key, reporter_id uuid, status text not null default 'open', created_at timestamptz default now());
  grant all on all tables in schema public to anon, authenticated;
  grant all on all sequences in schema public to anon, authenticated;
`);
const MIG = "20261207100000_competitive_formats.sql";
const BEFORE = [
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
];

await check("stops, changing nothing, if tournaments haven't been added", async () => {
  for (const f of BEFORE) await ex(withoutFingerprintCheck(readMigration(f)));
  await assert.rejects(ex(readMigration(MIG)), /STOPPED, nothing changed: run 20261206160000/);
  const [c] = await q(`select count(*)::int n from information_schema.columns where table_name = 'profiles' and column_name = 'level_short_matches'`);
  assert.equal(c.n, 0);
});

await ex(readMigration("20261206160000_tournaments.sql"));
await ex(readMigration(MIG));
await ex(readMigration(MIG)); // twice is safe

const org = "50000000-0000-4000-8000-000000000000";
const P = [1, 2, 3, 4, 5].map((i) => `50000000-0000-4000-8000-00000000000${i}`);
for (const [id, name] of [[org, "Org"], ...P.map((p, i) => [p, `Player ${i + 1}`])]) {
  await q(`insert into profiles (id, name, skill_level) values ($1, $2, 'Intermediate')`, [id, name]);
}
// Starting levels, as if each answered the questions (no counted matches yet).
const START = [4.0, 3.0, 3.5, 3.5, 2.0];
for (let i = 0; i < 5; i++) await q(`update profiles set level = $2, level_source = 'questionnaire', level_matches = 0 where id = $1`, [P[i], START[i]]);
const level = async (u) => Number((await q(`select level from profiles where id = $1`, [u]))[0].level);
const prof = async (u) => (await q(`select level, level_matches, level_short_matches from profiles where id = $1`, [u]))[0];

async function newNight(playType, people) {
  const [{ id }] = await as(org, () =>
    q(`insert into events (format, title, organiser_id, venue_name, starts_at, courts, max_players, scoring, points_per_match, play_type)
       values ('americano', 'Night', $1, 'House of Padel', now(), 1, 8, 'points', 24, $2) returning id`, [org, playType]));
  const ids = [];
  for (const [u, name] of people) {
    const [{ id: pid }] = await as(org, () => q(`insert into event_players (event_id, user_id, name) values ($1, $2, $3) returning id`, [id, u, name]));
    ids.push(pid);
  }
  return { id, ids };
}
async function startRound(ev, round, four, sittingOut = []) {
  await as(org, () =>
    q(`select start_event_round($1, $2, $3::jsonb, $4::bigint[])`, [
      ev.id, round, JSON.stringify([{ court: 1, team1: [four[0], four[1]], team2: [four[2], four[3]] }]), sittingOut,
    ]));
  return (await q(`select * from event_matches where event_id = $1 and round = $2`, [ev.id, round]))[0];
}
const state = async (table, id) => (await q(`select level_state from ${table} where id = $1`, [id]))[0].level_state;

await check("a friendly night works exactly as before: no confirmations, no level changes", async () => {
  const ev = await newNight("friendly", P.slice(0, 4).map((u, i) => [u, `P${i}`]));
  const m = await startRound(ev, 1, ev.ids);
  assert.equal(m.level_state, null);
  await as(P[0], () => q(`select enter_event_score($1, 15, 9)`, [m.id]));
  const [{ n }] = await q(`select count(*)::int n from event_score_entries`);
  assert.equal(n, 0);
  await assert.rejects(as(P[1], () => q(`select event_confirm_score($1, 15, 9)`, [m.id])), /friendly night/);
  assert.equal(await level(P[0]), 4.0);
});

let night;
await check("a competitive night with four app players: each court starts waiting for all four", async () => {
  night = await newNight("competitive", P.slice(0, 4).map((u, i) => [u, `P${i}`]));
  const m = await startRound(night, 1, night.ids);
  assert.equal(m.level_state, "waiting");
});

await check("the organiser (not on court) enters the score: the table shows it, but it isn't one of the four", async () => {
  const [m] = await q(`select * from event_matches where event_id = $1 and round = 1`, [night.id]);
  await as(org, () => q(`select enter_event_score($1, 15, 9)`, [m.id]));
  const [row] = await q(`select score1, score2 from event_matches where id = $1`, [m.id]);
  assert.deepEqual([row.score1, row.score2], [15, 9]);
  const [{ n }] = await q(`select count(*)::int n from event_score_entries where match_id = $1`, [m.id]);
  assert.equal(n, 0);
  assert.equal(await state("event_matches", m.id), "waiting");
});

await check("three of four confirm: still waiting, no level moves", async () => {
  const [m] = await q(`select * from event_matches where event_id = $1 and round = 1`, [night.id]);
  for (const u of P.slice(0, 3)) assert.equal((await as(u, () => q(`select event_confirm_score($1, 15, 9) s`, [m.id])))[0].s, "waiting");
  assert.equal(await level(P[0]), 4.0);
});

await check("the fourth confirms: levels move by a quarter of a normal match, the same as the app's maths", async () => {
  const [m] = await q(`select * from event_matches where event_id = $1 and round = 1`, [night.id]);
  const [{ s }] = await as(P[3], () => q(`select event_confirm_score($1, 15, 9) s`, [m.id]));
  assert.equal(s, "confirmed");
  const avg1 = (START[0] + START[1]) / 2;
  const avg2 = (START[2] + START[3]) / 2;
  for (let i = 0; i < 4; i++) {
    const team1 = i < 2;
    const expected = applyMatch({ level: START[i], matches: 0, teamAvg: team1 ? avg1 : avg2, oppAvg: team1 ? avg2 : avg1, won: team1, competitive: true, weight: 0.25 });
    const p = await prof(P[i]);
    assert.equal(Number(p.level), expected.level, `player ${i + 1}`);
    assert.equal(p.level_matches, 0, "a short match isn't a whole match");
    assert.equal(p.level_short_matches, 1);
    const [e] = await q(`select level_change from event_score_entries where match_id = $1 and user_id = $2`, [m.id, P[i]]);
    assert.equal(Number(e.level_change), expected.change);
  }
  // And it's a quarter of what a normal match would have done (to the hundredth).
  const full = applyMatch({ level: START[0], matches: 0, teamAvg: avg1, oppAvg: avg2, won: true, competitive: true });
  assert.ok(Math.abs((await level(P[0])) - START[0] - full.change / 4) <= 0.01);
});

await check("a confirmed score is locked, for players and the organiser", async () => {
  const [m] = await q(`select * from event_matches where event_id = $1 and round = 1`, [night.id]);
  await assert.rejects(as(org, () => q(`select enter_event_score($1, 14, 10)`, [m.id])), /can't change/);
  await assert.rejects(as(P[0], () => q(`select enter_event_score($1, 14, 10)`, [m.id])), /can't change/);
});

await check("a counted short match locks the starting level", async () => {
  await assert.rejects(as(P[0], () => q(`select set_starting_level(5, 'playtomic')`)), /comes from your match results/);
  await assert.rejects(as(P[0], () => q(`update profiles set level_short_matches = 0 where id = $1`, [P[0]])), /Levels change only/);
});

await check("Friendly/Competitive can't change once the night has started", async () => {
  await assert.rejects(as(org, () => q(`update events set play_type = 'friendly' where id = $1`, [night.id])), /can't switch/);
});

await check("one player enters a different score: disputed for good, no level moves", async () => {
  const before = await Promise.all(P.slice(0, 4).map(level));
  const m = await startRound(night, 2, night.ids);
  await as(P[0], () => q(`select enter_event_score($1, 15, 9)`, [m.id]));
  for (const u of P.slice(1, 3)) await as(u, () => q(`select event_confirm_score($1, 15, 9)`, [m.id]));
  const [{ s }] = await as(P[3], () => q(`select event_confirm_score($1, 14, 10) s`, [m.id]));
  assert.equal(s, "disputed");
  assert.deepEqual(await Promise.all(P.slice(0, 4).map(level)), before);
  await assert.rejects(as(P[3], () => q(`select event_confirm_score($1, 15, 9)`, [m.id])), /didn't match/);
  // The organiser can still fix the table so the night goes on; levels still don't move.
  await as(org, () => q(`select enter_event_score($1, 14, 10)`, [m.id]));
  assert.equal(await state("event_matches", m.id), "disputed");
  assert.deepEqual(await Promise.all(P.slice(0, 4).map(level)), before);
});

await check("four agree on a draw: no level moves", async () => {
  const before = await Promise.all(P.slice(0, 4).map(level));
  const m = await startRound(night, 3, night.ids);
  await as(P[0], () => q(`select enter_event_score($1, 12, 12)`, [m.id]));
  for (const u of P.slice(1, 4)) await as(u, () => q(`select event_confirm_score($1, 12, 12)`, [m.id]));
  assert.equal(await state("event_matches", m.id), "draw");
  assert.deepEqual(await Promise.all(P.slice(0, 4).map(level)), before);
});

await check("players can still confirm after the night has finished", async () => {
  const m = await startRound(night, 4, night.ids);
  await as(P[0], () => q(`select enter_event_score($1, 20, 4)`, [m.id]));
  await as(org, () => q(`update events set status = 'finished' where id = $1`, [night.id]));
  for (const u of P.slice(1, 4)) await as(u, () => q(`select event_confirm_score($1, 20, 4)`, [m.id]));
  assert.equal(await state("event_matches", m.id), "confirmed");
  // Fourth short match: one whole match towards reliability.
  const p = await prof(P[0]);
  assert.deepEqual([p.level_matches, p.level_short_matches], [0, 2]);
});

await check("four short matches add one match towards reliability", async () => {
  const ev = await newNight("competitive", P.slice(0, 4).map((u, i) => [u, `P${i}`]));
  for (let r = 1; r <= 2; r++) {
    const m = await startRound(ev, r, ev.ids);
    for (const u of P.slice(0, 4)) await as(u, () => (u === P[0] ? q(`select enter_event_score($1, 13, 11)`, [m.id]) : q(`select event_confirm_score($1, 13, 11)`, [m.id])));
  }
  const p = await prof(P[0]);
  assert.deepEqual([p.level_matches, p.level_short_matches], [1, 4]);
});

await check("a court with a guest never counts", async () => {
  const ev = await newNight("competitive", [[P[0], "A"], [P[1], "B"], [P[2], "C"], [null, "Guest"]]);
  const m = await startRound(ev, 1, ev.ids);
  assert.equal(m.level_state, "unrated");
  await as(P[0], () => q(`select enter_event_score($1, 15, 9)`, [m.id]));
  await assert.rejects(as(P[1], () => q(`select event_confirm_score($1, 15, 9)`, [m.id])), /guest/);
  const [{ n }] = await q(`select count(*)::int n from event_score_entries where match_id = $1`, [m.id]);
  assert.equal(n, 0);
});

await check("only the four on court can confirm", async () => {
  const ev = await newNight("competitive", P.slice(0, 4).map((u, i) => [u, `P${i}`]));
  const m = await startRound(ev, 1, ev.ids);
  await as(P[0], () => q(`select enter_event_score($1, 15, 9)`, [m.id]));
  await assert.rejects(as(P[4], () => q(`select event_confirm_score($1, 15, 9)`, [m.id])), /Only the four/);
  await assert.rejects(as(org, () => q(`select event_confirm_score($1, 15, 9)`, [m.id])), /Only the four/);
});

// ── Tournaments ──
async function newTournament(playType, pairs) {
  const [{ id }] = await as(org, () =>
    q(`insert into tournaments (name, organiser_id, venue_name, starts_at, format, max_pairs, play_type)
       values ('Cup', $1, 'House of Padel', now(), 'knockout', 4, $2) returning id`, [org, playType]));
  const entries = [];
  for (const [u, partner, partnerName] of pairs) {
    const [{ id: eid }] = await as(u, () =>
      q(`insert into tournament_entries (tournament_id, user_id, partner_id, partner_name, name) values ($1, $2, $3, $4, 'Pair') returning id`, [id, u, partner, partnerName]));
    entries.push(eid);
  }
  await as(org, () => q(`select tournament_save_draw($1, 'knockout', $2::jsonb)`, [id, JSON.stringify([{ slot: 0, a: entries[0], b: entries[1] }])]));
  const [m] = await q(`select * from tournament_matches where tournament_id = $1`, [id]);
  return { id, m };
}

await check("a competitive tournament final: confirmed after it finished, levels move in full", async () => {
  const before = await Promise.all(P.slice(0, 4).map(prof));
  const t = await newTournament("competitive", [[P[0], P[1], null], [P[2], P[3], null]]);
  await as(P[0], () => q(`select tournament_score($1, 6, 4)`, [t.m.id]));
  const [tt] = await q(`select status from tournaments where id = $1`, [t.id]);
  assert.equal(tt.status, "finished");
  assert.equal(await state("tournament_matches", t.m.id), "waiting");
  for (const u of P.slice(1, 4)) await as(u, () => q(`select tournament_confirm_score($1, 6, 4)`, [t.m.id]));
  assert.equal(await state("tournament_matches", t.m.id), "confirmed");
  const lv = before.map((b) => Number(b.level));
  const avg1 = (lv[0] + lv[1]) / 2;
  const avg2 = (lv[2] + lv[3]) / 2;
  for (let i = 0; i < 4; i++) {
    const team1 = i < 2;
    const expected = applyMatch({ level: lv[i], matches: before[i].level_matches, teamAvg: team1 ? avg1 : avg2, oppAvg: team1 ? avg2 : avg1, won: team1, competitive: true });
    const p = await prof(P[i]);
    assert.equal(Number(p.level), expected.level, `player ${i + 1}`);
    assert.equal(p.level_matches, before[i].level_matches + 1);
  }
});

await check("four players agree on a different score while the bracket can change: the bracket follows them", async () => {
  const t = await newTournament("competitive", [[P[0], P[1], null], [P[2], P[3], null]]);
  await as(org, () => q(`select tournament_score($1, 6, 4)`, [t.m.id]));
  for (const u of P.slice(0, 4)) await as(u, () => q(`select tournament_confirm_score($1, 4, 6)`, [t.m.id]));
  const [m] = await q(`select score1, score2, winner, entry2, level_state from tournament_matches where id = $1`, [t.m.id]);
  assert.deepEqual([m.score1, m.score2, m.level_state], [4, 6, "confirmed"]);
  assert.equal(m.winner, m.entry2);
});

await check("a pair with a partner typed by name never counts", async () => {
  const t = await newTournament("competitive", [[P[0], null, "Typed Name"], [P[2], P[3], null]]);
  await as(P[0], () => q(`select tournament_score($1, 6, 2)`, [t.m.id]));
  assert.equal(await state("tournament_matches", t.m.id), "unrated");
  await assert.rejects(as(P[2], () => q(`select tournament_confirm_score($1, 6, 2)`, [t.m.id])), /isn't on Padel Loop/);
});

await check("a friendly tournament is unchanged: nothing to confirm", async () => {
  const t = await newTournament("friendly", [[P[0], P[1], null], [P[2], P[3], null]]);
  await as(P[0], () => q(`select tournament_score($1, 6, 2)`, [t.m.id]));
  assert.equal(await state("tournament_matches", t.m.id), null);
  await assert.rejects(as(P[2], () => q(`select tournament_confirm_score($1, 6, 2)`, [t.m.id])), /friendly tournament/);
});

await check("nobody can write entries or levels directly", async () => {
  const ins = as(P[0], () => q(`insert into event_score_entries (match_id, user_id, score1, score2) values (1, $1, 1, 1)`, [P[0]]));
  await assert.rejects(ins);
  await assert.rejects(as(P[0], () => q(`select apply_format_level(array[$1]::uuid[], array[$1]::uuid[], 1, 1)`, [P[0]])));
});

await check("the undo puts everything back to Friendly, and is safe twice", async () => {
  const undo = fs.readFileSync(path.join(repoRoot, "supabase/undo/20261207100000_competitive_formats.undo.sql"), "utf8");
  await ex(undo);
  await ex(undo);
  const [c] = await q(`select count(*)::int n from information_schema.columns where table_name in ('profiles', 'event_matches', 'tournament_matches', 'tournaments')
                       and column_name in ('level_short_matches', 'level_state', 'play_type') and table_name <> 'events'`);
  assert.equal(c.n, 0);
  const [t] = await q(`select to_regclass('public.event_score_entries') a, to_regclass('public.events') b`);
  assert.deepEqual([t.a, t.b], [null, "events"]);
  const [{ n }] = await q(`select count(*)::int n from events where play_type <> 'friendly'`);
  assert.equal(n, 0);
  await assert.rejects(q(`update events set play_type = 'competitive' where id = 1`));
  // The original functions are back and still work.
  await ex(`update events set status = 'live' where id = ${night.id}`);
  const [m] = await q(`select id from event_matches where event_id = $1 and round = 4`, [night.id]);
  await as(org, () => q(`select enter_event_score($1, 5, 19)`, [m.id]));
  await as(P[4], () => q(`select set_starting_level(5, 'playtomic')`)); // the old version, working
  // And it can be applied again afterwards.
  await ex(readMigration(MIG));
});

console.log(`\n${passed} competitive checks passed`);
