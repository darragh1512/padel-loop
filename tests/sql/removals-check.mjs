// Checks 20261207110000_league_ladder_removals.sql and its undo in an
// in-memory Postgres (PGlite). Never touches the live database.
// Run: node tests/sql/removals-check.mjs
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
const MIG = "20261207110000_league_ladder_removals.sql";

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
]) await ex(withoutFingerprintCheck(readMigration(f)));

await check("stops, changing nothing, if competitive formats haven't been added", async () => {
  await assert.rejects(ex(readMigration(MIG)), /STOPPED, nothing changed: run 20261207100000/);
  const [c] = await q(`select count(*)::int n from information_schema.columns where table_name = 'league_fixtures' and column_name = 'status'`);
  assert.equal(c.n, 0);
});

await ex(readMigration("20261207100000_competitive_formats.sql"));
await ex(readMigration(MIG));
await ex(readMigration(MIG)); // twice is safe

const U = (n) => `60000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
for (let i = 1; i <= 9; i++) await q(`insert into profiles (id, name, skill_level) values ($1, $2, 'Intermediate')`, [U(i), `P${i}`]);
const notes = async (u, type) => (await q(`select message from notifications where user_id = $1 and type = $2`, [u, type])).map((r) => r.message);

// A confirmed normal game between two teams (how league fixtures get played).
let gid = 0;
async function confirmedGame(team1, team2, g1, g2) {
  gid++;
  await q(`insert into games (id, venue, location, game_time, skill_level, created_by) values ($1, 'Club', 'Area', now(), 'Intermediate', $2)`, [gid, team1[0]]);
  const [{ id }] = await q(`insert into match_results (game_id, submitted_by, status, winning_team, confirmed_at) values ($1, $2, 'pending', null, null) returning id`, [gid, team1[0]]);
  for (const [team, us] of [[1, team1], [2, team2]]) for (const u of us) await q(`insert into match_result_participants (result_id, user_id, team) values ($1, $2, $3)`, [id, u, team]);
  await q(`insert into match_result_sets values ($1, 1, $2, $3)`, [id, g1, g2]);
  await q(`update match_results set status = 'confirmed', winning_team = $2, confirmed_at = now() where id = $1`, [id, g1 > g2 ? 1 : 2]);
}

// ── Leagues: individuals ──
let lg;
await check("set-up: an individual league with fixtures, one already played", async () => {
  [{ id: lg }] = await as(U(1), () => q(`insert into leagues (name, organiser_id, mode, starts_on, weeks) values ('Tuesday League', $1, 'individual', current_date - 14, 4) returning id`, [U(1)]));
  for (let i = 1; i <= 8; i++) await as(U(1), () => q(`insert into league_entrants (league_id, user_id, name) values ($1, $2, $3)`, [lg, U(i), `P${i}`]));
  const fx = [
    { week: 1, team1: [U(1), U(2)], team2: [U(3), U(4)] },
    { week: 1, team1: [U(5), U(6)], team2: [U(7), U(8)] },
    { week: 2, team1: [U(1), U(3)], team2: [U(5), U(7)] },
    { week: 2, team1: [U(2), U(4)], team2: [U(6), U(8)] },
    { week: 3, team1: [U(4), U(5)], team2: [U(1), U(8)] },
  ];
  await as(U(1), () => q(`select league_set_fixtures($1, $2::jsonb)`, [lg, JSON.stringify(fx)]));
  await confirmedGame([U(1), U(2)], [U(3), U(4)], 12, 7); // week 1 played
  const rs = await q(`select * from league_results($1)`, [lg]);
  assert.equal(rs.length, 1);
});

await check("only the organiser can remove, and needs a reason and a choice", async () => {
  await assert.rejects(as(U(2), () => q(`select league_remove_player($1, $2, 'Moved away', 'cancel')`, [lg, U(4)])), /Only the organiser/);
  await assert.rejects(as(U(1), () => q(`select league_remove_player($1, $2, ' ', 'cancel')`, [lg, U(4)])), /Give a reason/);
  await assert.rejects(as(U(1), () => q(`select league_remove_player($1, $2, 'Moved away', 'maybe')`, [lg, U(4)])), /cancelled or given as walkovers/);
  await assert.rejects(as(U(1), () => q(`select league_remove_player($1, $2, 'Moved away', 'cancel')`, [lg, U(9)])), /not in this league/);
});

await check("walkovers: played fixtures stay, the rest go to the other side, everyone is told", async () => {
  const [{ n }] = await as(U(1), () => q(`select league_remove_player($1, $2, 'Moved to Cork', 'walkover') n`, [lg, U(4)]));
  assert.equal(n, 2); // week 2 (2,4 v 6,8) and week 3 (4,5 v 1,8); week 1 was played
  const fx = await q(`select week, team1, team2, status, walkover_winner, closed_reason from league_fixtures where league_id = $1 order by week, id`, [lg]);
  const has4 = (f) => f.team1.includes(U(4)) || f.team2.includes(U(4));
  for (const f of fx.filter(has4)) {
    if (f.week === 1) assert.equal(f.status, "scheduled");
    else {
      assert.equal(f.status, "walkover");
      assert.equal(f.walkover_winner, f.team1.includes(U(4)) ? 2 : 1);
      assert.equal(f.closed_reason, "Moved to Cork");
    }
  }
  assert.ok(fx.filter((f) => !has4(f)).every((f) => f.status === "scheduled"));
  const [en] = await q(`select removed_at, removed_reason, removed_by from league_entrants where league_id = $1 and user_id = $2`, [lg, U(4)]);
  assert.ok(en.removed_at);
  assert.equal(en.removed_by, U(1));
  assert.match((await notes(U(4), "league_removed"))[0], /removed from Tuesday League.*Moved to Cork.*past results stay/);
  assert.match((await notes(U(6), "league_fixture_closed"))[0], /walkover/);
  assert.match((await notes(U(2), "league_fixture_closed"))[0], /cancelled/, "their partner that week isn't given a win or a loss");
  // Week 1's played result still counts.
  assert.equal((await q(`select * from league_results($1)`, [lg])).length, 1);
});

await check("a game played later for a closed fixture doesn't count", async () => {
  await confirmedGame([U(2), U(4)], [U(6), U(8)], 6, 2);
  const ids = (await q(`select fixture_id from league_results($1)`, [lg])).map((r) => r.fixture_id);
  assert.equal(ids.length, 1);
});

await check("a removed player can't be removed twice", async () => {
  await assert.rejects(as(U(1), () => q(`select league_remove_player($1, $2, 'Again', 'cancel')`, [lg, U(4)])), /not in this league/);
});

// ── Leagues: fixed pairs, cancelled ──
await check("fixed pairs: removing one player removes the pair; cancel closes their fixtures", async () => {
  const [{ id }] = await as(U(1), () => q(`insert into leagues (name, organiser_id, mode, starts_on, weeks) values ('Pairs League', $1, 'pairs', current_date, 3) returning id`, [U(1)]));
  await as(U(1), () => q(`insert into league_entrants (league_id, user_id, partner_id, name) values ($1, $2, $3, 'A&B'), ($1, $4, $5, 'C&D'), ($1, $6, $7, 'E&F')`, [id, U(5), U(7), U(6), U(9), U(3), U(8)]));
  await as(U(1), () => q(`select league_set_fixtures($1, $2::jsonb)`, [id, JSON.stringify([
    { week: 1, team1: [U(5), U(7)], team2: [U(6), U(9)] },
    { week: 2, team1: [U(6), U(9)], team2: [U(3), U(8)] },
    { week: 3, team1: [U(3), U(8)], team2: [U(5), U(7)] },
  ])]));
  const [{ n }] = await as(U(1), () => q(`select league_remove_player($1, $2, 'Injured all season', 'cancel') n`, [id, U(9)]));
  assert.equal(n, 2);
  const st = (await q(`select week, status, walkover_winner from league_fixtures where league_id = $1 order by week`, [id])).map((f) => [f.week, f.status, f.walkover_winner]);
  assert.deepEqual(st, [[1, "cancelled", null], [2, "cancelled", null], [3, "scheduled", null]]);
  assert.equal((await notes(U(6), "league_removed")).length, 1, "the partner is told too");
  const [en] = await q(`select removed_at from league_entrants where league_id = $1 and user_id = $2`, [id, U(6)]);
  assert.ok(en.removed_at);
});

// ── Ladders ──
let ld;
const order = async () => (await q(`select user_id, position from ladder_rungs where ladder_id = $1 and removed_at is null order by position`, [ld])).map((r) => [r.user_id, r.position]);
await check("set-up: a ladder of six with an open challenge", async () => {
  [{ id: ld }] = await as(U(1), () => q(`insert into ladders (name, organiser_id, mode) values ('Club Ladder', $1, 'individual') returning id`, [U(1)]));
  for (let i = 1; i <= 6; i++) await as(U(1), () => q(`insert into ladder_rungs (ladder_id, user_id, name, position) values ($1, $2, $3, 1)`, [ld, U(i), `P${i}`]));
  const [{ id: r2 }] = await q(`select id from ladder_rungs where ladder_id = $1 and user_id = $2`, [ld, U(2)]);
  await as(U(4), () => q(`select ladder_challenge($1)`, [r2]));
});

await check("removing closes the gap, cancels open challenges and tells everyone", async () => {
  await assert.rejects(as(U(2), () => q(`select ladder_remove_player($1, $2, 'Left the club')`, [ld, U(2)])), /Only the organiser/);
  await as(U(1), () => q(`select ladder_remove_player($1, $2, 'Left the club')`, [ld, U(2)]));
  assert.deepEqual(await order(), [[U(1), 1], [U(3), 2], [U(4), 3], [U(5), 4], [U(6), 5]]);
  const [c] = await q(`select status from ladder_challenges where ladder_id = $1`, [ld]);
  assert.equal(c.status, "cancelled");
  assert.match((await notes(U(4), "ladder_result")).at(-1), /cancelled/);
  assert.match((await notes(U(2), "ladder_removed"))[0], /removed from Club Ladder.*Left the club/);
  // History is kept.
  const [{ n }] = await q(`select count(*)::int n from ladder_challenges where ladder_id = $1`, [ld]);
  assert.equal(n, 1);
});

await check("a removed player can't challenge or be challenged", async () => {
  const [{ id: r2 }] = await q(`select id from ladder_rungs where ladder_id = $1 and user_id = $2`, [ld, U(2)]);
  await assert.rejects(as(U(3), () => q(`select ladder_challenge($1)`, [r2])), /isn't on the ladder|Not on this ladder|up to 3 places/);
  const [{ id: r1 }] = await q(`select id from ladder_rungs where ladder_id = $1 and user_id = $2`, [ld, U(1)]);
  await assert.rejects(as(U(2), () => q(`select ladder_challenge($1)`, [r1])), /not on this ladder/);
  const [{ my_rung }] = await as(U(2), () => q(`select my_rung($1)`, [ld]));
  assert.equal(my_rung, null);
});

await check("the inactivity rule leaves removed players alone and keeps places 1 to n", async () => {
  await q(`update ladder_rungs set last_active_at = now() - interval '60 days' where ladder_id = $1`, [ld]);
  await q(`update ladder_rungs set last_active_at = now() where ladder_id = $1 and user_id = $2`, [ld, U(6)]);
  await as(null, () => q(`select ladder_tidy($1)`, [ld]));
  const pos = (await order()).map((r) => r[1]);
  assert.deepEqual(pos, [1, 2, 3, 4, 5]);
  const [r2] = await q(`select position from ladder_rungs where ladder_id = $1 and user_id = $2`, [ld, U(2)]);
  assert.equal(r2.position, null);
});

await check("the undo brings removed people back and is safe twice", async () => {
  const undo = fs.readFileSync(path.join(repoRoot, "supabase/undo/20261207110000_league_ladder_removals.undo.sql"), "utf8");
  await ex(undo);
  await ex(undo);
  const rungs = await q(`select user_id, position from ladder_rungs where ladder_id = $1 order by position`, [ld]);
  assert.deepEqual(rungs.map((r) => r.position), [1, 2, 3, 4, 5, 6]);
  assert.equal(rungs.at(-1).user_id, U(2));
  const [c] = await q(`select status from ladder_challenges where ladder_id = $1`, [ld]);
  assert.equal(c.status, "declined");
  const [{ n }] = await q(`select count(*)::int n from information_schema.columns where table_name in ('league_fixtures', 'league_entrants', 'ladder_rungs') and column_name in ('status', 'removed_at', 'walkover_winner')`);
  assert.equal(n, 0);
  assert.equal(await q(`select to_regprocedure('public.league_remove_player(bigint, uuid, text, text)') f`).then((r) => r[0].f), null);
  // The old league_results is back: the later game now fills the fixture again.
  assert.equal((await q(`select * from league_results($1)`, [lg])).length, 2);
  await ex(readMigration(MIG));
});

console.log(`\n${passed} removal checks passed`);
