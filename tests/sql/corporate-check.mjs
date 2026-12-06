// Checks 20261207120000_corporate_events.sql and its undo in an in-memory
// Postgres (PGlite), with a small stand-in for Supabase's storage tables.
// Never touches the live database.
// Run: node tests/sql/corporate-check.mjs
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
// Supabase storage, cut down to what the migration touches. (The avatars
// bucket is there already on live.)
const storageStandIn = `
  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated, anon;
  grant all on storage.objects to authenticated, anon;
  grant execute on function storage.foldername(text) to authenticated, anon;
  insert into storage.buckets (id, name, public, file_size_limit) values ('avatars', 'avatars', true, 5242880);
`;
const MIG = "20261207120000_corporate_events.sql";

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
]) await ex(withoutFingerprintCheck(readMigration(f)));

await check("stops, changing nothing, if removals haven't been added", async () => {
  await assert.rejects(ex(readMigration(MIG)), /STOPPED, nothing changed: run 20261207110000/);
});
await ex(readMigration("20261207110000_league_ladder_removals.sql"));
await check("stops, changing nothing, if storage is missing", async () => {
  await assert.rejects(ex(readMigration(MIG)), /storage is missing/);
  const [c] = await q(`select count(*)::int n from information_schema.columns where table_name = 'events' and column_name = 'is_corporate'`);
  assert.equal(c.n, 0);
});
await ex(storageStandIn);
await ex(readMigration(MIG));
await ex(readMigration(MIG)); // twice is safe

const org = "70000000-0000-4000-8000-000000000001";
const other = "70000000-0000-4000-8000-000000000002";
for (const [id, name] of [[org, "Orla"], [other, "Ollie"]]) await q(`insert into profiles (id, name, skill_level) values ($1, $2, 'Intermediate')`, [id, name]);
const newEvent = (who, cols = "", vals = "") =>
  as(who, () => q(`insert into events (format, title, organiser_id, venue_name, starts_at, courts, max_players, scoring, points_per_match${cols})
     values ('americano', 'Acme Americano', $1, 'House of Padel', now(), 2, 16, 'points', 24${vals}) returning id`, [who]));

await check("existing and normal nights aren't corporate", async () => {
  const [{ id }] = await newEvent(org);
  const [e] = await q(`select is_corporate, company_name, company_logo_path from events where id = $1`, [id]);
  assert.deepEqual([e.is_corporate, e.company_name, e.company_logo_path], [false, null, null]);
});

await check("a corporate night needs the company's name (1 to 60 characters)", async () => {
  await assert.rejects(newEvent(org, ", is_corporate", ", true"), /events_company/);
  await assert.rejects(newEvent(org, ", is_corporate, company_name", ", true, '   '"), /events_company/);
  await assert.rejects(newEvent(org, ", is_corporate, company_name", `, true, '${"x".repeat(61)}'`), /events_company/);
  await assert.rejects(newEvent(org, ", company_name", ", 'Acme'"), /events_company/, "a name without corporate");
  const [{ id }] = await newEvent(org, ", is_corporate, company_name", ", true, 'Acme Ltd'");
  assert.ok(id);
});

await check("the logo must be in the organiser's own folder", async () => {
  const [{ id }] = await newEvent(org, ", is_corporate, company_name, company_logo_path", `, true, 'Acme', '${org}/acme-logo.png'`);
  assert.ok(id);
  await assert.rejects(newEvent(org, ", is_corporate, company_name, company_logo_path", `, true, 'Acme', '${other}/acme-logo.png'`), /events_company_logo_path/);
  await assert.rejects(newEvent(org, ", is_corporate, company_name, company_logo_path", `, true, 'Acme', '${org}/../x.png'`), /events_company_logo_path/);
});

await check("the organiser can add the company later; nobody else can", async () => {
  const [{ id }] = await newEvent(org);
  const changed = await as(other, () => q(`update events set is_corporate = true, company_name = 'Evil' where id = $1 returning id`, [id]));
  assert.equal(changed.length, 0);
  await as(org, () => q(`update events set is_corporate = true, company_name = 'Acme' where id = $1`, [id]));
  const [e] = await q(`select company_name from events where id = $1`, [id]);
  assert.equal(e.company_name, "Acme");
});

await check("the logo bucket: public, images only (PNG, JPEG, WebP), 5 MB, like profile photos", async () => {
  const [b] = await q(`select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'event-logos'`);
  assert.equal(b.public, true);
  assert.equal(Number(b.file_size_limit), 5 * 1024 * 1024);
  assert.deepEqual(b.allowed_mime_types, ["image/png", "image/jpeg", "image/webp"]);
});

await check("organisers upload only into their own folder", async () => {
  await as(org, () => q(`insert into storage.objects (bucket_id, name, owner) values ('event-logos', $1, $2)`, [`${org}/logo.png`, org]));
  await assert.rejects(as(org, () => q(`insert into storage.objects (bucket_id, name, owner) values ('event-logos', $1, $2)`, [`${other}/logo.png`, org])), /row-level security/);
  await assert.rejects(as(null, () => q(`insert into storage.objects (bucket_id, name) values ('event-logos', $1)`, [`${org}/x.png`])), /row-level security|permission/);
  const gone = await as(other, () => q(`delete from storage.objects where name = $1 returning id`, [`${org}/logo.png`]));
  assert.equal(gone.length, 0);
});

await check("the undo makes every night normal again, closes uploads and is safe twice", async () => {
  const undo = fs.readFileSync(path.join(repoRoot, "supabase/undo/20261207120000_corporate_events.undo.sql"), "utf8");
  await ex(undo);
  await ex(undo);
  const [c] = await q(`select count(*)::int n from information_schema.columns where table_name = 'events' and column_name in ('is_corporate', 'company_name', 'company_logo_path')`);
  assert.equal(c.n, 0);
  const [b] = await q(`select public from storage.buckets where id = 'event-logos'`);
  assert.equal(b.public, false);
  await assert.rejects(as(org, () => q(`insert into storage.objects (bucket_id, name, owner) values ('event-logos', $1, $2)`, [`${org}/again.png`, org])), /row-level security/);
  const [{ n }] = await q(`select count(*)::int n from events`);
  assert.ok(n > 0, "events are kept");
  await ex(readMigration(MIG));
});

console.log(`\n${passed} corporate checks passed`);
