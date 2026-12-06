// Checks 20261206160000_tournaments.sql and its undo in an in-memory Postgres
// (PGlite). Never touches the live database.
// Run: node tests/sql/tournaments-check.mjs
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
const MIG = "20261206160000_tournaments.sql";

await check("stops, changing nothing, if the founders' area hasn't been added", async () => {
  await assert.rejects(ex(readMigration(MIG)), /STOPPED, nothing changed: run 20261206150000/);
  const [t] = await q(`select to_regclass('public.tournaments') as t`);
  assert.equal(t.t, null);
});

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
]) await ex(withoutFingerprintCheck(readMigration(f)));
await ex(readMigration(MIG));
await ex(readMigration(MIG)); // twice is safe

const U = (n) => `70000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
for (let i = 1; i <= 12; i++) await q(`insert into profiles (id, name, skill_level) values ($1, $2, 'Intermediate')`, [U(i), `P${i}`]);
const org = U(1);

const newTournament = (format, maxPairs, groups = null) =>
  as(org, () => q(`insert into tournaments (name, organiser_id, venue_name, starts_at, format, max_pairs, group_count)
                   values ('Winter Cup', $1, 'House of Padel', now() + interval '7 days', $2, $3, $4) returning id`, [org, format, maxPairs, groups]));

let tid;
const entry = async (who, partnerName) => (await as(who, () => q(`insert into tournament_entries (tournament_id, user_id, partner_name, name) values ($1, $2, $3, $4) returning id, status`, [tid, who, partnerName, `P & ${partnerName}`])))[0];

await check("pairs enter themselves; past the cap they go on the waiting list", async () => {
  [{ id: tid }] = await newTournament("knockout", 4);
  const statuses = [];
  for (let i = 2; i <= 7; i++) statuses.push((await entry(U(i), `Guest ${i}`)).status);
  assert.deepEqual(statuses, ["in", "in", "in", "in", "waiting", "waiting"]);
});

await check("you can't enter someone else, or be in two pairs", async () => {
  await assert.rejects(as(U(8), () => q(`insert into tournament_entries (tournament_id, user_id, partner_name, name) values ($1, $2, 'X', 'X')`, [tid, U(9)])), /row-level security/);
  await assert.rejects(as(U(9), () => q(`insert into tournament_entries (tournament_id, user_id, partner_id, name) values ($1, $2, $3, 'X')`, [tid, U(9), U(2)])), /already entered/);
});

await check("a withdrawal lets the first pair waiting in", async () => {
  const [e] = await q(`select id from tournament_entries where user_id = $1`, [U(3)]);
  await assert.rejects(as(U(9), () => q(`select tournament_withdraw($1)`, [e.id])), /Only the pair or the organiser/);
  await as(U(3), () => q(`select tournament_withdraw($1)`, [e.id]));
  const rows = await q(`select user_id, status from tournament_entries where tournament_id = $1 order by id`, [tid]);
  assert.deepEqual(rows.map((r) => r.status), ["in", "withdrawn", "in", "in", "in", "waiting"]);
});

const ins = async () => (await q(`select id from tournament_entries where tournament_id = $1 and status = 'in' order by id`, [tid])).map((r) => Number(r.id));

await check("only the organiser makes the draw, and it must hold every pair once", async () => {
  const [a, b, c, d] = await ins();
  const draw = JSON.stringify([{ slot: 0, a, b: d }, { slot: 1, a: b, b: c }]);
  await assert.rejects(as(U(2), () => q(`select tournament_save_draw($1, 'knockout', $2::jsonb)`, [tid, draw])), /Only the organiser/);
  const missing = JSON.stringify([{ slot: 0, a, b: d }, { slot: 1, a: b, b: null }]);
  await assert.rejects(as(org, () => q(`select tournament_save_draw($1, 'knockout', $2::jsonb)`, [tid, missing])), /each pair once/);
  await as(org, () => q(`select tournament_save_draw($1, 'knockout', $2::jsonb)`, [tid, draw]));
  const ms = await q(`select round, slot from tournament_matches where tournament_id = $1 order by round, slot`, [tid]);
  assert.deepEqual(ms.map((m) => `${m.round}.${m.slot}`), ["1.0", "1.1", "2.0"]);
  await assert.rejects(as(org, () => q(`select tournament_save_draw($1, 'knockout', $2::jsonb)`, [tid, draw])), /already been made/);
  await assert.rejects(entry(U(10), "Late"), /Entries are closed/);
});

await check("a player in the match enters the score; the winner moves to the final; the final finishes it", async () => {
  const [m0, m1, fin] = await q(`select id, entry1, entry2 from tournament_matches where tournament_id = $1 order by round, slot`, [tid]);
  await assert.rejects(as(U(9), () => q(`select tournament_score($1, 6, 2)`, [m0.id])), /Only the organiser or a player/);
  await assert.rejects(as(U(2), () => q(`select tournament_score($1, 6, 6)`, [m0.id])), /there has to be a winner/);
  await as(U(2), () => q(`select tournament_score($1, 6, 2)`, [m0.id])); // U(2)'s pair is entry1 of match 0
  await as(org, () => q(`select tournament_score($1, 3, 6)`, [m1.id]));
  const [f] = await q(`select entry1, entry2 from tournament_matches where id = $1`, [fin.id]);
  assert.deepEqual([Number(f.entry1), Number(f.entry2)], [Number(m0.entry1), Number(m1.entry2)]);
  await as(org, () => q(`select tournament_score($1, 7, 5)`, [fin.id]));
  const [t] = await q(`select status from tournaments where id = $1`, [tid]);
  assert.equal(t.status, "finished");
  await assert.rejects(as(org, () => q(`select tournament_score($1, 2, 6)`, [m0.id])), /closed|already been played/);
});

await check("byes go straight through to round 2", async () => {
  [{ id: tid }] = await newTournament("knockout", 8);
  for (let i = 2; i <= 4; i++) await entry(U(i), `G${i}`);
  const [a, b, c] = await ins();
  await as(org, () => q(`select tournament_save_draw($1, 'knockout', $2::jsonb)`, [tid, JSON.stringify([{ slot: 0, a, b: null }, { slot: 1, a: b, b: c }])]));
  const [fin] = await q(`select entry1, entry2 from tournament_matches where tournament_id = $1 and round = 2`, [tid]);
  assert.equal(Number(fin.entry1), a);
  assert.equal(fin.entry2, null);
});

await check("groups then knockout: the knockout waits for every group match", async () => {
  [{ id: tid }] = await newTournament("groups", 8, 2);
  for (let i = 2; i <= 5; i++) await entry(U(i), `G${i}`);
  const [a, b, c, d] = await ins();
  const groups = JSON.stringify([{ group: 1, slot: 0, a, b: d }, { group: 2, slot: 0, a: b, b: c }]);
  await assert.rejects(as(org, () => q(`select tournament_save_draw($1, 'group', $2::jsonb)`, [tid, JSON.stringify([{ group: 1, slot: 0, a, b: d }])])), /Every pair must be in the groups/);
  await as(org, () => q(`select tournament_save_draw($1, 'group', $2::jsonb)`, [tid, groups]));
  const ko = JSON.stringify([{ slot: 0, a, b: c }]);
  await assert.rejects(as(org, () => q(`select tournament_save_draw($1, 'knockout', $2::jsonb)`, [tid, ko])), /Finish every group match/);
  for (const m of await q(`select id from tournament_matches where tournament_id = $1 and stage = 'group'`, [tid])) {
    await as(org, () => q(`select tournament_score($1, 6, 4)`, [m.id]));
  }
  await as(org, () => q(`select tournament_save_draw($1, 'knockout', $2::jsonb)`, [tid, ko]));
  const [t] = await q(`select status from tournaments where id = $1`, [tid]);
  assert.equal(t.status, "knockout");
});

await check("anyone with the link can see a tournament; matches can't be written directly", async () => {
  const rows = await as(null, () => q(`select * from tournament_matches where tournament_id = $1`, [tid]));
  assert.ok(rows.length > 0);
  const upd = await as(org, () => q(`update tournament_matches set score1 = 9 where tournament_id = $1 returning id`, [tid]));
  assert.equal(upd.length, 0);
});

await check("the founders' dashboard starts counting tournaments", async () => {
  await q(`update profiles set is_admin = true where id = $1`, [org]);
  await q(`insert into founder_access (user_id, label) values ($1, 'Test')`, [org]);
  const [{ founder_overview: o }] = await as(org, () => q(`select founder_overview(28)`));
  assert.equal(o.totals.tournaments, 3);
});

await check("the undo removes it all and leaves everything else", async () => {
  const undo = fs.readFileSync(path.join(repoRoot, "supabase/undo/20261206160000_tournaments.undo.sql"), "utf8");
  await ex(undo);
  await ex(undo);
  const [t] = await q(`select to_regclass('public.tournaments') t, to_regclass('public.events') e`);
  assert.deepEqual([t.t, t.e], [null, "events"]);
  await ex(readMigration(MIG));
});

console.log(`\n${passed} tournament checks passed`);
