// Checks 20261206130000_leagues_ladders.sql and its undo in an in-memory
// Postgres (PGlite). Never touches the live database.
// Run: node tests/sql/leagues-ladders-check.mjs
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
  grant all on all tables in schema public to anon, authenticated;
  grant all on all sequences in schema public to anon, authenticated;
`);
const MIG = "20261206130000_leagues_ladders.sql";

await check("stops, changing nothing, if social nights haven't been added", async () => {
  await assert.rejects(ex(readMigration(MIG)), /STOPPED, nothing changed: run 20261206120000_social_events/);
  const [t] = await q(`select to_regclass('public.leagues') as t`);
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
]) await ex(withoutFingerprintCheck(readMigration(f)));

const U = (n) => `50000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const names = ["Aoife", "Brian", "Ciara", "Dara", "Eoin", "Fiona", "Gar", "Hana"];
for (let i = 1; i <= 8; i++) await q(`insert into profiles (id, name, skill_level) values ($1, $2, 'Intermediate')`, [U(i), names[i - 1]]);
const outsider = U(99);
await q(`insert into profiles (id, name, skill_level) values ($1, 'Outsider', 'Intermediate')`, [outsider]);

await ex(readMigration(MIG));
await ex(readMigration(MIG)); // twice is safe

// ── Leagues ──
let leagueId;
await check("an organiser creates a fixed-pairs league with four pairs", async () => {
  [{ id: leagueId }] = await as(U(1), () => q(`insert into leagues (name, organiser_id, mode, starts_on, weeks) values ('Winter League', $1, 'pairs', current_date - 7, 6) returning id`, [U(1)]));
  await as(U(1), () => q(`insert into league_entrants (league_id, user_id, partner_id, name) values
     ($1, $2, $3, 'A & B'), ($1, $4, $5, 'C & D'), ($1, $6, $7, 'E & F'), ($1, $8, $9, 'G & H')`,
    [leagueId, U(1), U(2), U(3), U(4), U(5), U(6), U(7), U(8)]));
  await assert.rejects(as(U(1), () => q(`insert into league_entrants (league_id, user_id, name) values ($1, $2, 'No partner')`, [leagueId, outsider])), /row-level security/);
});

await check("only the organiser sets fixtures, once, and only with league players; players are notified", async () => {
  const fx = JSON.stringify([
    { week: 1, team1: [U(1), U(2)], team2: [U(3), U(4)] },
    { week: 1, team1: [U(5), U(6)], team2: [U(7), U(8)] },
  ]);
  await assert.rejects(as(U(2), () => q(`select league_set_fixtures($1, $2::jsonb)`, [leagueId, fx])), /Only the organiser/);
  const bad = JSON.stringify([{ week: 1, team1: [U(1), outsider], team2: [U(3), U(4)] }]);
  await assert.rejects(as(U(1), () => q(`select league_set_fixtures($1, $2::jsonb)`, [leagueId, bad])), /must be in the league/);
  const [{ league_set_fixtures: n }] = await as(U(1), () => q(`select league_set_fixtures($1, $2::jsonb)`, [leagueId, fx]));
  assert.equal(n, 2);
  await assert.rejects(as(U(1), () => q(`select league_set_fixtures($1, $2::jsonb)`, [leagueId, fx])), /already set/);
  const notes = await q(`select user_id from notifications where type = 'league_fixture'`);
  assert.equal(notes.length, 8);
  await assert.rejects(as(U(1), () => q(`insert into league_fixtures (league_id, week, team1, team2) values ($1, 2, $2, $3)`, [leagueId, [U(1), U(2)], [U(5), U(6)]])), /row-level security/);
});

async function confirmedMatch(team1, team2, sets, confirmedAt = "now()") {
  const [{ id }] = await q(`insert into match_results (game_id, submitted_by, status, confirmed_at) values ((select coalesce(max(game_id), 0) + 1 from match_results), $1, 'confirmed', ${confirmedAt}) returning id`, [team1[0]]);
  for (const u of team1) await q(`insert into match_result_participants (result_id, user_id, team) values ($1, $2, 1)`, [id, u]);
  for (const u of team2) await q(`insert into match_result_participants (result_id, user_id, team) values ($1, $2, 2)`, [id, u]);
  for (const [i, [a, b]] of sets.entries()) await q(`insert into match_result_sets values ($1, $2, $3, $4)`, [id, i + 1, a, b]);
  return id;
}

await check("results come from confirmed matches with exactly those teams, either way round", async () => {
  await confirmedMatch([U(4), U(3)], [U(2), U(1)], [[6, 3], [6, 4]]); // C&D beat A&B, teams listed the other way
  await confirmedMatch([U(5), U(7)], [U(6), U(8)], [[6, 0], [6, 0]]); // wrong teams: doesn't count
  const [{ id: pending }] = await q(`insert into match_results (game_id, submitted_by, status) values (999, $1, 'pending') returning id`, [U(5)]);
  for (const [u, t] of [[U(5), 1], [U(6), 1], [U(7), 2], [U(8), 2]]) await q(`insert into match_result_participants (result_id, user_id, team) values ($1, $2, $3)`, [pending, u, t]);
  const rows = await as(null, () => q(`select f.team1, r.team1_games, r.team2_games from league_results($1) r join league_fixtures f on f.id = r.fixture_id`, [leagueId]));
  assert.equal(rows.length, 1, "only the confirmed match with the right teams counts");
  // Fixture team1 is A&B (sorted), who lost 7-12.
  assert.deepEqual([rows[0].team1_games, rows[0].team2_games], [7, 12]);
});

await check("a match confirmed before the fixture's week doesn't count", async () => {
  const [{ id: l2 }] = await as(U(1), () => q(`insert into leagues (name, organiser_id, mode, starts_on, weeks) values ('Spring', $1, 'individual', current_date + 14, 4) returning id`, [U(1)]));
  await as(U(1), () => q(`insert into league_entrants (league_id, user_id, name) values ($1,$2,'A'),($1,$3,'B'),($1,$4,'C'),($1,$5,'D')`, [l2, U(1), U(2), U(3), U(4)]));
  await as(U(1), () => q(`select league_set_fixtures($1, $2::jsonb)`, [l2, JSON.stringify([{ week: 1, team1: [U(1), U(2)], team2: [U(3), U(4)] }])]));
  const rows = await q(`select * from league_results($1)`, [l2]);
  assert.equal(rows.length, 0);
});

// ── Ladders ──
let ladderId;
const rung = {};
await check("an organiser builds a ladder; new players go to the bottom", async () => {
  [{ id: ladderId }] = await as(U(1), () => q(`insert into ladders (name, organiser_id, mode, accept_hours, inactive_days) values ('Club Ladder', $1, 'individual', 24, 14) returning id`, [U(1)]));
  for (let i = 1; i <= 6; i++) {
    const [{ id, position }] = await as(U(1), () => q(`insert into ladder_rungs (ladder_id, user_id, name, position) values ($1, $2, $3, 99) returning id, position`, [ladderId, U(i), names[i - 1]]));
    rung[i] = id;
    assert.equal(position, i);
  }
});
const order = async () => (await q(`select user_id from ladder_rungs where ladder_id = $1 order by position`, [ladderId])).map((r) => names[Number(r.user_id.slice(-2)) - 1]);

await check("you can challenge up to 3 places above, not 4, not below; the defender is notified", async () => {
  await assert.rejects(as(U(5), () => q(`select ladder_challenge($1)`, [rung[1]])), /up to 3 places above/);
  await assert.rejects(as(U(2), () => q(`select ladder_challenge($1)`, [rung[3]])), /up to 3 places above/);
  await assert.rejects(as(outsider, () => q(`select ladder_challenge($1)`, [rung[3]])), /not on this ladder/);
  await as(U(5), () => q(`select ladder_challenge($1)`, [rung[2]]));
  const notes = await q(`select message from notifications where type = 'ladder_challenge' and user_id = $1`, [U(2)]);
  assert.equal(notes.length, 1);
  await assert.rejects(as(U(6), () => q(`select ladder_challenge($1)`, [rung[5]])), /already has a challenge open/);
});

await check("the defender accepts; the winning challenger takes the higher place, the rest move down one", async () => {
  const [c] = await q(`select id from ladder_challenges where challenger_id = $1`, [rung[5]]);
  await assert.rejects(as(U(3), () => q(`select ladder_respond($1, true)`, [c.id])), /Only the challenged player/);
  await as(U(2), () => q(`select ladder_respond($1, true)`, [c.id]));
  await assert.rejects(as(U(3), () => q(`select ladder_report($1, true, '6-3 6-4')`, [c.id])), /Only the two sides or the organiser/);
  await as(U(5), () => q(`select ladder_report($1, true, '6-3 6-4')`, [c.id]));
  assert.deepEqual(await order(), ["Aoife", "Eoin", "Brian", "Ciara", "Dara", "Fiona"]);
});

await check("positions can't be edited directly", async () => {
  const rows = await as(U(6), () => q(`update ladder_rungs set position = 1 where id = $1 returning id`, [rung[6]]));
  assert.equal(rows.length, 0);
});

await check("a challenge not accepted in time goes to the challenger", async () => {
  await as(U(6), () => q(`select ladder_challenge($1)`, [rung[4]])); // Fiona (6th) challenges Dara (5th)
  await q(`update ladder_challenges set respond_by = now() - interval '1 minute' where challenger_id = $1 and status = 'pending'`, [rung[6]]);
  const [c] = await q(`select id from ladder_challenges where challenger_id = $1 and status = 'pending'`, [rung[6]]);
  await assert.rejects(as(U(4), () => q(`select ladder_respond($1, true)`, [c.id])), /run out/);
  await as(null, () => q(`select ladder_tidy($1)`, [ladderId]));
  assert.deepEqual(await order(), ["Aoife", "Eoin", "Brian", "Ciara", "Fiona", "Dara"]);
  const [after] = await q(`select status, challenger_won from ladder_challenges where id = $1`, [c.id]);
  assert.deepEqual(after, { status: "expired", challenger_won: true });
});

await check("declining hands the challenger the place", async () => {
  await as(U(3), () => q(`select ladder_challenge($1)`, [rung[2]])); // Ciara (4th) challenges Brian (3rd)
  const [c] = await q(`select id from ladder_challenges where challenger_id = $1 and status = 'pending'`, [rung[3]]);
  await as(U(2), () => q(`select ladder_respond($1, false)`, [c.id]));
  assert.deepEqual(await order(), ["Aoife", "Eoin", "Ciara", "Brian", "Fiona", "Dara"]);
});

await check("someone inactive for the ladder's days drops one place, once per period", async () => {
  await q(`update ladder_rungs set last_active_at = now() - interval '30 days' where id = $1`, [rung[1]]); // Aoife
  await as(null, () => q(`select ladder_tidy($1)`, [ladderId]));
  assert.deepEqual(await order(), ["Eoin", "Aoife", "Ciara", "Brian", "Fiona", "Dara"]);
  await as(null, () => q(`select ladder_tidy($1)`, [ladderId]));
  assert.deepEqual(await order(), ["Eoin", "Aoife", "Ciara", "Brian", "Fiona", "Dara"], "dropped twice in one period");
});

await check("the undo removes it all and leaves everything else", async () => {
  const undo = fs.readFileSync(path.join(repoRoot, "supabase/undo/20261206130000_leagues_ladders.undo.sql"), "utf8");
  await ex(undo);
  await ex(undo);
  const [t] = await q(`select to_regclass('public.leagues') l, to_regclass('public.ladders') d, to_regclass('public.events') e, to_regclass('public.notifications') n`);
  assert.deepEqual([t.l, t.d, t.e, t.n], [null, null, "events", "notifications"]);
  await ex(readMigration(MIG));
});

console.log(`\n${passed} leagues and ladders checks passed`);
