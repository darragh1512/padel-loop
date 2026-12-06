// Checks 20261206110000_venues.sql in an in-memory Postgres (PGlite).
// Never touches the live database. Run: node tests/sql/venues-check.mjs
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { baseSchema, readMigration, withoutFingerprintCheck } from "./base-schema.mjs";

const db = new PGlite();
const ex = (s) => db.exec(s);
const q = async (s, p) => (await db.query(s, p)).rows;
let passed = 0;
const check = async (name, fn) => {
  await fn();
  passed++;
  console.log("PASS", name);
};

await ex(baseSchema);
const uid = "30000000-0000-4000-8000-000000000001";
await q(`insert into profiles (id, name, skill_level) values ($1, 'Aoife', 'Intermediate')`, [uid]);

await check("stops, changing nothing, if the levels migration hasn't run", async () => {
  await assert.rejects(ex(readMigration("20261206110000_venues.sql")), /STOPPED, nothing changed: run 20261206100000/);
  const [t] = await q(`select to_regclass('public.venues') as t`);
  assert.equal(t.t, null);
});

for (const f of [
  "20260812000000_ratings.sql",
  "20261106200000_rating_change.sql",
  "20261129120000_unrated_results.sql",
  "20261110120000_protect_profile_columns.sql",
  "20261206100000_levels_0_to_7.sql",
]) await ex(withoutFingerprintCheck(readMigration(f)));

// Games as people typed them before venues existed.
const typed = [
  [1, "Westwood Leopardstown", "Leopardstown"], // West Wood
  [2, "house of padel", "Tallaght"],            // House of Padel
  [3, "Leopardstown", "Leopardstown"],          // two venues there: left alone
  [4, "Padel Club Dublin", "Sandyford"],        // not a listed venue: left alone
  [5, "Elm Park", "Donnybrook"],                // Elm Park
  [6, "David Lloyd Riverview", "Clonskeagh"],   // one venue, two patterns: still one venue
];
for (const [id, venue, area] of typed) {
  await q(`insert into games (id, venue, location, game_time, skill_level, created_by) values ($1,$2,$3, now() + interval '2 days','Intermediate',$4)`, [id, venue, area, uid]);
}

await ex(`select setval(pg_get_serial_sequence('games','id'), 100)`);
const mig = readMigration("20261206110000_venues.sql");
await ex(mig);
await ex(mig); // twice is safe

await check("24 venues, each with a source, a website or booking page, and a pin in Dublin", async () => {
  const rows = await q(`select * from venues`);
  assert.equal(rows.length, 24);
  for (const v of rows) {
    assert.match(v.source_url, /^https:\/\//, v.slug);
    assert.ok(v.website == null || /^https:\/\//.test(v.website), v.slug);
    assert.ok(v.latitude > 53.1 && v.latitude < 53.6 && v.longitude > -6.6 && v.longitude < -6.0, `${v.slug} isn't in County Dublin`);
    assert.equal(v.location_checked, false);
  }
});

await check("obvious club names are linked; unclear ones are left alone", async () => {
  const rows = await q(`select g.id, v.slug from games g left join venues v on v.id = g.venue_id order by g.id`);
  assert.deepEqual(rows.map((r) => r.slug), [
    "west-wood-leopardstown", "house-of-padel", null, null, "elm-park", "david-lloyd-riverview",
  ]);
});

await check("linking existing games doesn't rewrite what people typed", async () => {
  const [g] = await q(`select venue, location from games where id = 1`);
  assert.deepEqual(g, { venue: "Westwood Leopardstown", location: "Leopardstown" });
});

await check("a new game at a venue shows that venue's name and area", async () => {
  const [v] = await q(`select id from venues where slug = 'bushy-park'`);
  const [g] = await q(
    `insert into games (venue, location, game_time, skill_level, created_by, venue_id) values ('bushy', 'x', now() + interval '1 day', 'Intermediate', $1, $2) returning venue, location`,
    [uid, v.id],
  );
  assert.deepEqual(g, { venue: "Bushy Park Tennis & Padel Club", location: "Terenure" });
});

await check("a weekly copy keeps its venue", async () => {
  const [v] = await q(`select id from venues where slug = 'halpenny-padel'`);
  // series_id = 60 is what the recurring-games migration's trigger gives a series root.
  await q(`insert into games (id, venue, location, game_time, skill_level, created_by, venue_id, recurs_weekly, series_id) values (60, 'Halpenny', 'x', now() - interval '1 hour', 'Intermediate', $1, $2, true, 60)`, [uid, v.id]);
  await q(`insert into games (id, venue, location, game_time, skill_level, created_by, series_id) values (61, 'Halpenny Padel', 'Dublin Airport', now() + interval '7 days' - interval '1 hour', 'Intermediate', $1, 60)`, [uid]);
  const [copy] = await q(`select venue_id from games where id = 61`);
  assert.equal(Number(copy.venue_id), Number(v.id));
});

await check("anyone can read venues; nobody can change them from the app", async () => {
  await ex(`set role anon`);
  try {
    const rows = await q(`select count(*)::int as n from venues`);
    assert.equal(rows[0].n, 24);
  } finally {
    await ex(`reset role`);
  }
  await ex(`set test.uid='${uid}'; set role authenticated`);
  try {
    const changed = await q(`update venues set name = 'Mine' returning id`);
    assert.equal(changed.length, 0);
    await assert.rejects(q(`insert into venues (slug, name, address, area, latitude, longitude, courts, setting, source_url) values ('x','x','x','x',53.3,-6.2,1,'indoor','https://x')`), /row-level security/);
  } finally {
    await ex(`reset role; reset test.uid`);
  }
});

await check("deleting a venue unlinks its games instead of deleting them", async () => {
  await ex(`delete from venues where slug = 'elm-park'`);
  const [g] = await q(`select venue_id, venue from games where id = 5`);
  assert.equal(g.venue_id, null);
  assert.equal(g.venue, "Elm Park");
});

await check("after the undo, games keep what they show", async () => {
  await ex(readMigration("../undo/20261206110000_venues.undo.sql"));
  const [v] = await q(`select id from venues where slug = 'house-of-padel'`);
  const [g] = await q(
    `insert into games (venue, location, game_time, skill_level, created_by, venue_id) values ('HoP', 'D24', now() + interval '1 day', 'Intermediate', $1, $2) returning venue, location`,
    [uid, v.id],
  );
  assert.deepEqual(g, { venue: "HoP", location: "D24" });
});

console.log(`\n${passed} passed`);
