// Checks 20261206140000_corporate_enquiries.sql and
// 20261206150000_founders_area.sql, and their undo files, in an in-memory
// Postgres (PGlite). Never touches the live database.
// Run: node tests/sql/founders-check.mjs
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
const CORP = "20261206140000_corporate_enquiries.sql";
const FOUND = "20261206150000_founders_area.sql";

await check("both stop, changing nothing, if run too early", async () => {
  await assert.rejects(ex(readMigration(CORP)), /STOPPED, nothing changed: run 20261206130000/);
  await assert.rejects(ex(readMigration(FOUND)), /STOPPED, nothing changed: run 20261206140000/);
  const [t] = await q(`select to_regclass('public.corporate_enquiries') c, to_regclass('public.founder_access') f`);
  assert.deepEqual([t.c, t.f], [null, null]);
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
]) await ex(withoutFingerprintCheck(readMigration(f)));
for (const f of [CORP, FOUND, CORP, FOUND]) await ex(readMigration(f)); // twice is safe

const founder = "60000000-0000-4000-8000-000000000001";
const adminOnly = "60000000-0000-4000-8000-000000000002";
const listedNotAdmin = "60000000-0000-4000-8000-000000000003";
const player = "60000000-0000-4000-8000-000000000004";
for (const [id, name, admin] of [[founder, "Darragh", true], [adminOnly, "Admin", true], [listedNotAdmin, "Listed", false], [player, "Player", false]]) {
  await q(`insert into profiles (id, name, skill_level, is_admin) values ($1, $2, 'Intermediate', $3)`, [id, name, admin]);
}
await q(`insert into founder_access (user_id, label) values ($1, 'Darragh'), ($2, 'Listed')`, [founder, listedNotAdmin]);

const enquiry = (email = "sam@acme.ie") =>
  q(`insert into corporate_enquiries (company, contact_name, email, team_size, preferred_dates, venue_preference, package)
     values ('Acme Ltd', 'Sam', $1, 24, 'Fridays in January', 'South Dublin', 'team_social')`, [email]);

await check("anyone, signed in or not, can send an enquiry", async () => {
  await as(null, () => enquiry());
  await as(player, () => enquiry("pat@acme.ie"));
  const [{ n }] = await q(`select count(*)::int n from corporate_enquiries`);
  assert.equal(n, 2);
});

await check("nobody can read enquiries back from the app, not even an admin", async () => {
  await assert.rejects(as(null, () => q(`select * from corporate_enquiries`)), /permission denied/);
  await assert.rejects(as(adminOnly, () => q(`select * from corporate_enquiries`)), /permission denied/);
  await assert.rejects(as(founder, () => q(`select * from corporate_enquiries`)), /permission denied/);
});

await check("an enquiry can't arrive pre-marked, and bad details are refused", async () => {
  await assert.rejects(as(null, () => q(`insert into corporate_enquiries (company, contact_name, email, team_size, status) values ('X', 'Y', 'a@b.ie', 10, 'closed')`)), /permission denied/);
  await assert.rejects(as(null, () => enquiry("not-an-email")), /corporate_email_format/);
  await assert.rejects(as(null, () => q(`insert into corporate_enquiries (company, contact_name, email, team_size) values ('X', 'Y', 'a@b.ie', 1)`)), /corporate_team_size/);
});

await check("the same email is limited to 3 a day", async () => {
  await as(null, () => enquiry("SAM@acme.ie")); // same address, different case
  await as(null, () => enquiry("sam@acme.ie"));
  await assert.rejects(as(null, () => enquiry("sam@acme.ie")), /already have your enquiry/);
});

await check("only an approved admin is a founder: the list alone or admin alone isn't enough", async () => {
  const who = async (uid) => (await as(uid, () => q(`select is_founder() f`)))[0].f;
  assert.equal(await who(founder), true);
  assert.equal(await who(adminOnly), false);
  assert.equal(await who(listedNotAdmin), false);
  assert.equal(await who(player), false);
  await assert.rejects(as(null, () => q(`select is_founder()`)), /permission denied/);
});

await check("the approved list can't be read or changed from the app", async () => {
  await assert.rejects(as(founder, () => q(`select * from founder_access`)), /permission denied/);
  await assert.rejects(as(adminOnly, () => q(`insert into founder_access (user_id, label) values ($1, 'Me')`, [adminOnly])), /permission denied/);
});

await check("non-founders get an error and no numbers", async () => {
  for (const uid of [adminOnly, listedNotAdmin, player]) {
    await assert.rejects(as(uid, () => q(`select founder_overview(28)`)), /Only approved founders/);
  }
  await assert.rejects(as(null, () => q(`select founder_overview(28)`)), /permission denied/);
  await assert.rejects(as(player, () => q(`select founder_set_enquiry_status(1, 'closed')`)), /Only approved founders/);
});

await check("a founder sees the numbers: sign-ups, games, fill rate, venues, retention, reports, enquiries", async () => {
  const [v] = await q(`select id, name from venues where slug = 'house-of-padel'`);
  // Two games last week at House of Padel: one filled, one not.
  for (const [id, full] of [[1, true], [2, false]]) {
    await q(`insert into games (id, venue, location, game_time, skill_level, created_by, created_at, venue_id, max_players)
             values ($1, 'House of Padel', 'Tallaght', now() - interval '8 days', 'Intermediate', $2, now() - interval '10 days', $3, 4)`, [id, founder, v.id]);
    const ps = full ? [founder, adminOnly, listedNotAdmin, player] : [founder];
    for (const u of ps) await q(`insert into game_players (game_id, user_id) values ($1, $2)`, [id, u]);
  }
  await q(`insert into reports (status) values ('open'), ('open'), ('resolved')`);
  const [{ founder_overview: o }] = await as(founder, () => q(`select founder_overview(28)`));
  assert.equal(o.days, 28);
  assert.equal(o.signups_by_day.length, 28);
  assert.equal(o.weeks.length, 8);
  assert.equal(o.totals.players, 4);
  assert.equal(o.totals.games_created, 2);
  assert.equal(o.totals.games_filled, 1);
  assert.equal(o.totals.reports_waiting, 2);
  assert.equal(o.totals.enquiries_new, 4);
  assert.equal(o.totals.tournaments, null, "no tournaments table yet: shown as not switched on");
  assert.deepEqual(o.top_venues[0], { name: "House of Padel", games: 2, filled: 1 });
  assert.equal(o.enquiries.length, 4);
  assert.equal(o.enquiries[0].company, "Acme Ltd");
  const active = o.weeks.reduce((s, w) => s + w.active, 0);
  assert.ok(active >= 4, "players in last week's games count as active");
});

await check("a founder can mark an enquiry contacted", async () => {
  const [{ id }] = await q(`select id from corporate_enquiries order by id limit 1`);
  await as(founder, () => q(`select founder_set_enquiry_status($1, 'contacted')`, [id]));
  const [r] = await q(`select status from corporate_enquiries where id = $1`, [id]);
  assert.equal(r.status, "contacted");
});

await check("the undo files remove both and leave everything else", async () => {
  for (const f of ["20261206150000_founders_area.undo.sql", "20261206140000_corporate_enquiries.undo.sql"]) {
    const undo = fs.readFileSync(path.join(repoRoot, "supabase/undo", f), "utf8");
    await ex(undo);
    await ex(undo);
  }
  const [t] = await q(`select to_regclass('public.corporate_enquiries') c, to_regclass('public.founder_access') f, to_regclass('public.leagues') l, to_regprocedure('public.is_admin()') a`);
  assert.deepEqual([t.c, t.f, t.l, t.a], [null, null, "leagues", "is_admin()"]);
  await ex(readMigration(CORP));
  await ex(readMigration(FOUND));
});

console.log(`\n${passed} enquiries and founders checks passed`);
