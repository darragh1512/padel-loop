// Checks 20261206100000_levels_0_to_7.sql in an in-memory Postgres (PGlite).
// Never touches the live database. Run: node tests/sql/levels-check.mjs
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { applyMatch } from "../../src/lib/level.ts";
import { baseSchema, readMigration, withoutFingerprintCheck } from "./base-schema.mjs";

const db = new PGlite();
const ex = (s) => db.exec(s);
const q = async (s, p) => (await db.query(s, p)).rows;
const num = (v) => (v == null ? null : Number(v));
let passed = 0;
const check = async (name, fn) => {
  await fn();
  passed++;
  console.log("PASS", name);
};

await ex(baseSchema);
// The rating history as it is on live, in order.
for (const f of [
  "20260812000000_ratings.sql",
  "20261106200000_rating_change.sql",
  "20261129120000_unrated_results.sql",
  "20261110120000_protect_profile_columns.sql",
]) await ex(withoutFingerprintCheck(readMigration(f)));

const id = (n) => `30000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const asUser = async (uid, sql, params) => {
  await ex(`set test.uid='${uid}'; set role authenticated`);
  try {
    return await q(sql, params);
  } finally {
    await ex(`reset role; reset test.uid`);
  }
};

// ── Old-style data, as it is before the migration ──
const players = [
  [1, "Aoife", "Beginner"], [2, "Cian", "Intermediate"], [3, "Niamh", "Advanced"], [4, "Eoin", "Pro"],
  [5, "Saoirse", null], [6, "Fionn", "Improver"], [7, "Ciara", "Intermediate"], [8, "Rory", "Intermediate"],
];
for (const [n, name, skill] of players) await q(`insert into profiles (id, name, skill_level) values ($1,$2,$3)`, [id(n), name, skill]);
// One rated match before the change: 1 & 2 beat 3 & 4.
await q(`insert into games (id, venue, location, game_time, skill_level, created_by) values (1,'Old Club','Ringsend', now() - interval '3 days','Intermediate',$1)`, [id(1)]);
await q(`insert into games (id, venue, location, game_time, skill_level, created_by) values (2,'Old Club','Ringsend', now() + interval '3 days','Advanced',$1)`, [id(1)]);
await q(`insert into games (id, venue, location, game_time, skill_level, created_by) values (3,'Old Club','Ringsend', now() + interval '3 days','Something else',$1)`, [id(1)]);
await q(`insert into match_results (id, game_id, submitted_by) values (1, 1, $1)`, [id(1)]);
for (const [n, team] of [[1, 1], [2, 1], [3, 2], [4, 2]]) await q(`insert into match_result_participants (result_id, user_id, team) values (1,$1,$2)`, [id(n), team]);
await ex(`update match_results set status='confirmed', winning_team=1, confirmed_at=now() where id=1`);
const before = await q(`select id, rating from profiles order by id`);
const eloOf = (n) => before.find((r) => r.id === id(n)).rating;

// ── Run the migration twice ──
const mig = readMigration("20261206100000_levels_0_to_7.sql");
await ex(mig);

await check("players with a rated match convert from their Elo", async () => {
  const [p1] = await q(`select level, level_matches, level_source from profiles where id=$1`, [id(1)]);
  assert.equal(num(p1.level), Math.round(Math.min(7, Math.max(0, 3.5 + (eloOf(1) - 1000) / 100)) * 100) / 100);
  assert.equal(p1.level_matches, 1);
  assert.equal(p1.level_source, "converted");
});

await check("players without matches convert from their word; no word means no level", async () => {
  const rows = await q(`select id, level, level_source from profiles where id = any($1) order by id`, [[id(5), id(6), id(7)]]);
  assert.equal(rows[0].level, null);
  assert.equal(rows[0].level_source, null);
  assert.equal(num(rows[1].level), 2.5);
  assert.equal(num(rows[2].level), 3.5);
});

await check("games convert to ranges and stay competitive", async () => {
  const g = await q(`select id, level_min, level_max, is_competitive from games order by id`);
  assert.deepEqual(g.map((r) => [num(r.level_min), num(r.level_max), r.is_competitive]), [[2.5, 4, true], [4, 7, true], [0, 7, true]]);
});

await check("past results show their change on the new scale", async () => {
  const rows = await q(`select rating_change, level_change from match_result_participants where result_id=1`);
  for (const r of rows) assert.equal(num(r.level_change), Math.round((r.rating_change / 100) * 100) / 100);
});

await check("running the migration again converts nothing twice", async () => {
  await ex(`update profiles set level = 6.66 where id = '${id(2)}'`);
  await ex(mig);
  const [p2] = await q(`select level from profiles where id=$1`, [id(2)]);
  assert.equal(num(p2.level), 6.66);
  await ex(`update profiles set level = 3.5 where id = '${id(2)}'`);
});

// Helper: play and confirm a match on a new game.
let nextGame = 10, nextResult = 10;
async function play({ team1, team2, winner, competitive = true, rated = true }) {
  const g = nextGame++, r = nextResult++;
  await q(`insert into games (id, venue, location, game_time, skill_level, created_by, is_competitive, level_min, level_max) values ($1,'Club','Area', now(),'Intermediate',$2,$3,0,7)`, [g, id(team1[0]), competitive]);
  await q(`insert into match_results (id, game_id, submitted_by, counts_for_rating) values ($1,$2,$3,$4)`, [r, g, id(team1[0]), rated]);
  for (const n of team1) await q(`insert into match_result_participants (result_id, user_id, team) values ($1,$2,1)`, [r, id(n)]);
  for (const n of team2) await q(`insert into match_result_participants (result_id, user_id, team) values ($1,$2,2)`, [r, id(n)]);
  const snap = await q(`select id, level, level_matches from profiles`);
  await ex(`update match_results set status='confirmed', winning_team=${winner}, confirmed_at=now() where id=${r}`);
  return { g, r, snap };
}

await check("a competitive match moves levels exactly as the app's maths says", async () => {
  const team1 = [6, 7], team2 = [8, 2];
  const { r, snap } = await play({ team1, team2, winner: 2 });
  const lv = (n) => num(snap.find((s) => s.id === id(n)).level) ?? 3.5;
  const avg = (t) => t.reduce((s, n) => s + lv(n), 0) / t.length;
  for (const [team, opp, won] of [[team1, team2, false], [team2, team1, true]]) {
    for (const n of team) {
      const s = snap.find((x) => x.id === id(n));
      const want = applyMatch({ level: lv(n), matches: s.level_matches, teamAvg: avg(team), oppAvg: avg(opp), won, competitive: true });
      const [after] = await q(`select level, level_matches from profiles where id=$1`, [id(n)]);
      const [part] = await q(`select level_change from match_result_participants where result_id=$1 and user_id=$2`, [r, id(n)]);
      assert.ok(Math.abs(num(after.level) - want.level) < 0.011, `player ${n}: db ${after.level} vs app ${want.level}`);
      assert.ok(Math.abs(num(part.level_change) - want.change) < 0.011);
      assert.equal(after.level_matches, want.matches);
    }
  }
});

await check("a player without a level plays as 3.5 and comes out with one", async () => {
  await play({ team1: [5, 6], team2: [7, 8], winner: 1 });
  const [p5] = await q(`select level, level_source, level_matches from profiles where id=$1`, [id(5)]);
  assert.ok(num(p5.level) > 3.5);
  assert.equal(p5.level_source, "results");
  assert.equal(p5.level_matches, 1);
});

await check("a friendly moves no level but counts for reliability", async () => {
  const { r, snap } = await play({ team1: [1, 2], team2: [3, 4], winner: 2, competitive: false });
  for (const n of [1, 2, 3, 4]) {
    const s = snap.find((x) => x.id === id(n));
    const [after] = await q(`select level, level_matches from profiles where id=$1`, [id(n)]);
    assert.equal(num(after.level), num(s.level));
    assert.equal(after.level_matches, s.level_matches + 1);
  }
  const parts = await q(`select level_change from match_result_participants where result_id=$1`, [r]);
  assert.ok(parts.every((p) => num(p.level_change) === 0));
});

await check("guest and 2-player games still change nothing at all", async () => {
  const { r, snap } = await play({ team1: [1, 2], team2: [3, 4], winner: 1, rated: false });
  for (const n of [1, 2, 3, 4]) {
    const s = snap.find((x) => x.id === id(n));
    const [after] = await q(`select level, level_matches from profiles where id=$1`, [id(n)]);
    assert.equal(num(after.level), num(s.level));
    assert.equal(after.level_matches, s.level_matches);
  }
  const parts = await q(`select level_change from match_result_participants where result_id=$1`, [r]);
  assert.ok(parts.every((p) => p.level_change == null));
});

await check("a confirmed result is only ever applied once", async () => {
  const [{ r }] = [{ r: nextResult - 3 }];
  const snap = await q(`select id, level from profiles order by id`);
  await ex(`update match_results set status='disputed' where id=${r}; update match_results set status='confirmed' where id=${r}`);
  assert.deepEqual(await q(`select id, level from profiles order by id`), snap);
});

await check("a new player sets their starting level from the questions", async () => {
  await q(`insert into profiles (id, name, skill_level) values ($1,'New','Beginner')`, [id(20)]);
  const [{ set_starting_level }] = await asUser(id(20), `select set_starting_level(2.4, 'questionnaire')`);
  assert.equal(num(set_starting_level), 2.4);
  const [p] = await q(`select level, level_source, skill_level from profiles where id=$1`, [id(20)]);
  assert.deepEqual([num(p.level), p.level_source, p.skill_level], [2.4, "questionnaire", "Improver"]);
  await asUser(id(20), `select set_starting_level(4.25, 'playtomic')`);
  const [p2] = await q(`select level, level_source from profiles where id=$1`, [id(20)]);
  assert.deepEqual([num(p2.level), p2.level_source], [4.25, "playtomic"]);
});

await check("the starting level is refused out of range or after a counted match", async () => {
  await assert.rejects(asUser(id(20), `select set_starting_level(7.5, 'playtomic')`), /0 to 7/);
  await assert.rejects(asUser(id(20), `select set_starting_level(3, 'made-up')`), /questionnaire/);
  await assert.rejects(asUser(id(1), `select set_starting_level(6, 'playtomic')`), /match results/);
});

await check("players can't edit their own level directly", async () => {
  await assert.rejects(asUser(id(20), `update profiles set level = 7 where id = '${id(20)}'`), /Levels change only/);
  await assert.rejects(asUser(id(20), `update profiles set level_matches = 99 where id = '${id(20)}'`), /Levels change only/);
  await asUser(id(20), `update profiles set bio = 'hi' where id = '${id(20)}'`);
});

await check("a new profile can't arrive with a level", async () => {
  await asUser(id(21), `insert into profiles (id, name, skill_level, level, level_matches) values ('${id(21)}','Sneaky','Pro', 7, 50)`);
  const [p] = await q(`select level, level_matches from profiles where id=$1`, [id(21)]);
  assert.deepEqual([p.level, p.level_matches], [null, 0]);
});

await check("an older app sending only the word still gets a range", async () => {
  await q(`insert into games (id, venue, location, game_time, skill_level, created_by) values (50,'Club','Area', now() + interval '1 day','Beginner',$1)`, [id(1)]);
  const [g] = await q(`select level_min, level_max, skill_level from games where id=50`);
  assert.deepEqual([num(g.level_min), num(g.level_max), g.skill_level], [0.5, 2.5, "Beginner"]);
});

await check("a new app's range keeps the word in step", async () => {
  await q(`insert into games (id, venue, location, game_time, skill_level, created_by, level_min, level_max) values (51,'Club','Area', now() + interval '1 day','Beginner',$1, 4.5, 6)`, [id(1)]);
  const [g] = await q(`select level_min, level_max, skill_level from games where id=51`);
  assert.deepEqual([num(g.level_min), num(g.level_max), g.skill_level], [4.5, 6, "Advanced"]);
});

await check("weekly copies keep the range and Friendly/Competitive", async () => {
  await q(`insert into games (id, venue, location, game_time, skill_level, created_by, level_min, level_max, is_competitive, series_id) values (60,'Club','Area', now() - interval '1 hour','Intermediate',$1, 3.0, 3.5, false, 60)`, [id(1)]);
  await q(`insert into games (id, venue, location, game_time, skill_level, created_by, series_id) values (61,'Club','Area', now() + interval '7 days','Intermediate',$1, 60)`, [id(1)]);
  const [g] = await q(`select level_min, level_max, is_competitive from games where id=61`);
  assert.deepEqual([num(g.level_min), num(g.level_max), g.is_competitive], [3, 3.5, false]);
});

await check("Friendly/Competitive is locked once the match has started", async () => {
  await assert.rejects(q(`update games set is_competitive = false where id = 10`), /can't switch/);
  await q(`update games set is_competitive = false where id = 51`);
});

await check("ranges outside 0–7 are refused", async () => {
  await assert.rejects(q(`update games set level_min = 5, level_max = 4 where id = 51`), /games_level_range/);
});

// ── The undo file puts the old behaviour back ──
await ex(readMigration("../undo/20261206100000_levels_0_to_7.undo.sql"));

await check("after the undo, a confirmed result moves the Elo rating again", async () => {
  await q(`insert into games (id, venue, location, game_time, skill_level, created_by) values (90,'Old Club','Ringsend', now() - interval '1 day','Intermediate',$1)`, [id(1)]);
  await q(`insert into match_results (id, game_id, submitted_by) values (90, 90, $1)`, [id(1)]);
  for (const [n, team] of [[1, 1], [2, 1], [3, 2], [4, 2]]) await q(`insert into match_result_participants (result_id, user_id, team) values (90,$1,$2)`, [id(n), team]);
  const before = await q(`select id, rating from profiles where id = any($1) order by id`, [[id(1), id(3)]]);
  await ex(`update match_results set status='confirmed', winning_team=1, confirmed_at=now() where id=90`);
  const after = await q(`select id, rating from profiles where id = any($1) order by id`, [[id(1), id(3)]]);
  assert.ok(after[0].rating > before[0].rating, "the winner's Elo didn't go up");
  assert.ok(after[1].rating < before[1].rating, "the loser's Elo didn't go down");
});

await check("after the undo, games save without ranges and players can't set a level", async () => {
  await q(`insert into games (id, venue, location, game_time, skill_level, created_by) values (91,'Old Club','Ringsend', now() + interval '1 day','Advanced',$1)`, [id(1)]);
  const [g] = await q(`select level_min from games where id = 91`);
  assert.equal(g.level_min, null);
  await assert.rejects(asUser(id(5), `select public.set_starting_level(3.5, 'questionnaire')`), /does not exist/);
});

console.log(`\n${passed} passed`);
