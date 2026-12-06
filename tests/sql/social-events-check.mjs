// Checks 20261206120000_social_events.sql and its undo in an in-memory
// Postgres (PGlite). Never touches the live database.
// Run: node tests/sql/social-events-check.mjs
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
const MIG = "20261206120000_social_events.sql";

await check("stops, changing nothing, if venues haven't been added", async () => {
  await assert.rejects(ex(readMigration(MIG)), /STOPPED, nothing changed: run 20261206110000_venues/);
  const [t] = await q(`select to_regclass('public.events') as t`);
  assert.equal(t.t, null);
});

for (const f of [
  "20260812000000_ratings.sql",
  "20261106200000_rating_change.sql",
  "20261129120000_unrated_results.sql",
  "20261110120000_protect_profile_columns.sql",
  "20261206100000_levels_0_to_7.sql",
  "20261206110000_venues.sql",
]) await ex(withoutFingerprintCheck(readMigration(f)));

const org = "40000000-0000-4000-8000-000000000001";
const p2 = "40000000-0000-4000-8000-000000000002";
const outsider = "40000000-0000-4000-8000-000000000003";
const banned = "40000000-0000-4000-8000-000000000004";
for (const [id, name] of [[org, "Aoife"], [p2, "Brian"], [outsider, "Ciara"], [banned, "Dan"]]) {
  await q(`insert into profiles (id, name, skill_level) values ($1, $2, 'Intermediate')`, [id, name]);
}
await q(`insert into suspensions (user_id) values ($1)`, [banned]);

await ex(readMigration(MIG));
await ex(readMigration(MIG)); // twice is safe

const newEvent = (who, extra = "") =>
  as(who, () => q(`insert into events (format, title, organiser_id, venue_name, starts_at, courts, max_players, scoring, points_per_match ${extra ? ", mexicano_start" : ""})
     values ('${extra ? "mexicano" : "americano"}', 'Friday Americano', $1, 'House of Padel', now() + interval '1 day', 2, 8, 'points', 24 ${extra ? ", 'level'" : ""}) returning id`, [who]));

let eventId;
const pids = [];
await check("an organiser creates an event and adds app players and guests", async () => {
  [{ id: eventId }] = await newEvent(org);
  await as(org, async () => {
    const rows = await q(
      `insert into event_players (event_id, user_id, name) values ($1, $2, 'Aoife M'), ($1, $3, 'Brian K') returning id`,
      [eventId, org, p2],
    );
    pids.push(...rows.map((r) => r.id));
    for (let i = 0; i < 7; i++) {
      const [{ id }] = await q(`insert into event_players (event_id, name) values ($1, $2) returning id`, [eventId, `Guest ${i + 1}`]);
      pids.push(id);
    }
  });
  assert.equal(pids.length, 9);
});

await check("anyone with the link can see the event, signed in or not", async () => {
  const rows = await as(null, () => q(`select title from events where id = $1`, [eventId]));
  assert.equal(rows.length, 1);
  const players = await as(null, () => q(`select name from event_players where event_id = $1`, [eventId]));
  assert.equal(players.length, 9);
});

await check("someone else can't add players, edit or score the event", async () => {
  await assert.rejects(as(outsider, () => q(`insert into event_players (event_id, name) values ($1, 'Sneaky')`, [eventId])), /row-level security/);
  const upd = await as(outsider, () => q(`update events set title = 'Mine now' where id = $1 returning id`, [eventId]));
  assert.equal(upd.length, 0);
  await assert.rejects(as(outsider, () => q(`select start_event_round($1, 1, '[]'::jsonb, '{}')`, [eventId])), /Only the organiser/);
});

await check("events are friendly only: competitive is refused (levels never move)", async () => {
  await assert.rejects(
    as(org, () => q(`update events set play_type = 'competitive' where id = $1`, [eventId])),
    /events_play_type/,
  );
});

await check("a suspended player can't create an event", async () => {
  await assert.rejects(newEvent(banned), /suspended/);
});

const round1 = (ids) => JSON.stringify([
  { court: 1, team1: [ids[0], ids[1]], team2: [ids[2], ids[3]] },
  { court: 2, team1: [ids[4], ids[5]], team2: [ids[6], ids[7]] },
]);

await check("a round must place every player once", async () => {
  await assert.rejects(as(org, () => q(`select start_event_round($1, 1, $2::jsonb, '{}')`, [eventId, round1(pids)])), /Every player who's in/);
  const dup = [...pids.slice(0, 7), pids[0]];
  await assert.rejects(as(org, () => q(`select start_event_round($1, 1, $2::jsonb, $3)`, [eventId, round1(dup), [pids[8]]])), /Every player who's in/);
  await assert.rejects(as(org, () => q(`select start_event_round($1, 2, $2::jsonb, $3)`, [eventId, round1(pids), [pids[8]]])), /already started/);
});

await check("the organiser starts round 1; the event goes live", async () => {
  await as(org, () => q(`select start_event_round($1, 1, $2::jsonb, $3)`, [eventId, round1(pids), [pids[8]]]));
  const [e] = await q(`select status, current_round from events where id = $1`, [eventId]);
  assert.deepEqual(e, { status: "live", current_round: 1 });
  const ms = await q(`select court from event_matches where event_id = $1 order by court`, [eventId]);
  assert.deepEqual(ms.map((m) => m.court), [1, 2]);
});

await check("the round counter can't be moved by hand", async () => {
  await assert.rejects(as(org, () => q(`update events set current_round = 5 where id = $1`, [eventId])), /Next Round/);
});

await check("the next round waits until every court has a score", async () => {
  await assert.rejects(as(org, () => q(`select start_event_round($1, 2, $2::jsonb, $3)`, [eventId, round1(pids), [pids[8]]])), /every court's score/);
});

const [m1, m2] = await q(`select id from event_matches where event_id = $1 order by court`, [eventId]);

await check("a player on the court enters its score; scores must add up to the points", async () => {
  await assert.rejects(as(p2, () => q(`select enter_event_score($1, 13, 10)`, [m1.id])), /add up to 24/);
  await as(p2, () => q(`select enter_event_score($1, 13, 11)`, [m1.id]));
  const [m] = await q(`select score1, score2, entered_by from event_matches where id = $1`, [m1.id]);
  assert.deepEqual(m, { score1: 13, score2: 11, entered_by: p2 });
});

await check("a player not on that court can't enter its score; the organiser can", async () => {
  await assert.rejects(as(p2, () => q(`select enter_event_score($1, 12, 12)`, [m2.id])), /Only the organiser or a player on this court/);
  await assert.rejects(as(outsider, () => q(`select enter_event_score($1, 12, 12)`, [m2.id])), /Only the organiser or a player on this court/);
  await as(org, () => q(`select enter_event_score($1, 12, 12)`, [m2.id]));
});

await check("scores can't be written directly, only through the function", async () => {
  const rows = await as(org, () => q(`update event_matches set score1 = 24, score2 = 0 where id = $1 returning id`, [m1.id]));
  assert.equal(rows.length, 0);
  await assert.rejects(as(org, () => q(`insert into event_rounds (event_id, round) values ($1, 9)`, [eventId])), /row-level security/);
});

await check("a drop-out is marked out and a late joiner added; round 2 uses who's here", async () => {
  await as(org, () => q(`update event_players set status = 'out', left_round = 1 where id = $1`, [pids[3]]));
  const [{ id: late }] = await as(org, () => q(`insert into event_players (event_id, name, joined_round) values ($1, 'Late Lisa', 2) returning id`, [eventId]));
  const here = pids.filter((p) => p !== pids[3]).concat(late); // 9 players again
  await as(org, () => q(`select start_event_round($1, 2, $2::jsonb, $3)`, [eventId, round1(here), [here[8]]]));
  const [e] = await q(`select current_round from events where id = $1`, [eventId]);
  assert.equal(e.current_round, 2);
});

await check("a player who has played can't be deleted (only marked out)", async () => {
  await assert.rejects(as(org, () => q(`delete from event_players where id = $1`, [pids[0]])), /foreign key/);
});

await check("no more than 32 players in", async () => {
  const [{ id }] = await newEvent(org);
  await as(org, async () => {
    for (let i = 0; i < 32; i++) await q(`insert into event_players (event_id, name) values ($1, $2)`, [id, `P${i}`]);
    await assert.rejects(q(`insert into event_players (event_id, name) values ($1, 'One too many')`, [id]), /up to 32 players/);
  });
});

await check("finishing locks the event: no more scores or rounds", async () => {
  await as(org, () => q(`update events set status = 'finished' where id = $1`, [eventId]));
  const [e] = await q(`select finished_at is not null as done from events where id = $1`, [eventId]);
  assert.equal(e.done, true);
  await assert.rejects(as(org, () => q(`select enter_event_score($1, 20, 4)`, [m1.id])), /while the event is on/);
  await assert.rejects(as(org, () => q(`update events set status = 'live' where id = $1`, [eventId])), /has ended/);
});

await check("the undo removes it all and leaves everything else", async () => {
  const undo = fs.readFileSync(path.join(repoRoot, "supabase/undo/20261206120000_social_events.undo.sql"), "utf8");
  await ex(undo);
  await ex(undo); // twice is safe
  const [t] = await q(`select to_regclass('public.events') e, to_regclass('public.event_matches') m, to_regclass('public.venues') v`);
  assert.deepEqual([t.e, t.m, t.v], [null, null, "venues"]);
  await ex(readMigration(MIG)); // and it can go back on afterwards
});

console.log(`\n${passed} social events checks passed`);
