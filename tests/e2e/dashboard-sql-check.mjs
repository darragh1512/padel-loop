import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
const repo = process.argv[2];
const db = new PGlite();
const ex = (s) => db.exec(s);
const q = (s, p) => db.query(s, p);
await ex(`
create role authenticated; create role anon; create schema auth;
create table auth.users (id uuid primary key, email text, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
alter default privileges in schema public grant all on tables to anon, authenticated;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
create table profiles (id uuid primary key, name text, skill_level text, onboarded_at timestamptz, is_admin boolean default false, rating int);
create table games (id bigserial primary key, created_by uuid, created_at timestamptz default now(), game_time timestamptz, venue text, location text, skill_level text, max_players int default 4, guest_count int default 0, status text default 'active', group_id bigint);
create table game_players (game_id bigint, user_id uuid);
create table messages (id bigserial primary key, game_id bigint, group_id bigint, user_id uuid, body text, created_at timestamptz default now());
create table notifications (id bigserial primary key, user_id uuid, game_id bigint, type text, message text, read boolean default false, created_at timestamptz default now());
create table match_results (id bigserial primary key, game_id bigint unique, submitted_by uuid, status text default 'pending', winning_team smallint, created_at timestamptz default now(), confirmed_at timestamptz);
create table match_result_participants (result_id bigint, user_id uuid, team int, attended boolean);
create table reports (id bigserial primary key, status text default 'open');
create table game_removals (game_id bigint, user_id uuid);
create function is_admin() returns boolean language sql stable security definer as $$ select coalesce((select is_admin from profiles where id = auth.uid()), false) $$;
grant all on all tables in schema public to anon, authenticated; grant all on all sequences in schema public to anon, authenticated;
`);
await ex(fs.readFileSync(repo + "/supabase/migrations/20261129150000_launch_signups.sql", "utf8"));
const mig = fs.readFileSync(repo + "/supabase/migrations/20261129160000_founder_dashboard.sql", "utf8");
await ex(mig);
await ex(mig);
await ex(`grant all on all tables in schema public to anon, authenticated; grant all on all sequences in schema public to anon, authenticated;`);

// ── an empty app first, for the empty-state test ──
{
  const adminId = "20000000-0000-4000-8000-000000000001";
  await q(`insert into profiles (id, name, is_admin) values ($1, 'Admin', true)`, [adminId]);
  await ex(`set test.uid='${adminId}'; set role authenticated`);
  const { rows: [{ admin_dashboard: empty }] } = await q(`select admin_dashboard('week')`);
  fs.writeFileSync(`${repo}/tests/e2e/fixtures/dashboard-empty.json`, JSON.stringify(empty, null, 2));
  await ex(`reset role; reset test.uid`);
  await q(`delete from profiles where id = $1`, [adminId]);
  console.log("empty app:", JSON.stringify(empty.working), JSON.stringify(empty.funnel));
}

// ── demo data: 8 weeks of a small club scene, deterministic ──
const H = 3600e3, D = 24 * H, now = Date.now();
const iso = (t) => new Date(t).toISOString();
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const levels = ["Beginner", "Improver", "Intermediate", "Intermediate", "Intermediate", "Advanced", "Advanced", "Pro"];
const names = ["Aoife", "Cian", "Niamh", "Darragh", "Saoirse", "Eoin", "Clodagh", "Tomás", "Róisín", "Fionn", "Ciara", "Oisín", "Emer", "Seán", "Gráinne", "Conor", "Méabh", "Liam", "Sinéad", "Rory"];
const people = [];
for (let i = 0; i < 40; i++) {
  const id = `20000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
  const joined = now - (56 - i * 1.3) * D;
  people.push({ id, name: `${names[i % 20]} ${String.fromCharCode(65 + (i % 26))}.`, level: i < 6 ? "Intermediate" : levels[i % 8], joined });
}
people[0].admin = true;
for (const p of people) {
  await q(`insert into auth.users values ($1, $2, $3)`, [p.id, `p${p.id.slice(-3)}@example.test`, iso(p.joined)]);
  await q(`insert into profiles (id, name, skill_level, onboarded_at, is_admin) values ($1,$2,$3,$4,$5)`, [p.id, p.name, p.level, rnd() < 0.8 ? iso(p.joined + H) : null, !!p.admin]);
}
const clubs = [["Riverside Padel", "Ringsend"], ["Harbour Padel Club", "Dún Laoghaire"], ["Northside Padel", "Santry"], ["Parkview Padel", "Sandyford"]];
const reasons = ["not_enough_players", "court_unavailable", "weather", "plans_changed", null];
let gamesMade = 0;
for (let day = -55; day <= 6; day++) {
  const perDay = day > -14 ? 3 : 2;
  for (let k = 0; k < perDay; k++) {
    const org = people[Math.floor(rnd() * Math.min(40, 10 + (day + 56) / 2))];
    if (org.joined > now + day * D) continue;
    const hour = [7, 12, 18, 19, 20][Math.floor(rnd() * 5)];
    const gameTime = now + day * D + (hour - 12) * H;
    const created = gameTime - (rnd() < 0.2 ? 10 * H : (2 + rnd() * 5) * D);
    const [venue, area] = clubs[Math.floor(rnd() * clubs.length)];
    const cancelled = rnd() < 0.08;
    const { rows: [{ id }] } = await q(
      `insert into games (created_by, created_at, game_time, venue, location, skill_level, status, cancel_reason, cancelled_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [org.id, iso(created), iso(gameTime), venue, area, org.level, cancelled ? "cancelled" : "active", cancelled ? reasons[Math.floor(rnd() * 5)] : null, cancelled ? iso(gameTime - 5 * H) : null],
    );
    gamesMade++;
    const target = rnd() < 0.7 ? 4 : 1 + Math.floor(rnd() * 3);
    const roster = new Set([org.id]);
    // Newer players play less: rosters are mostly drawn from the first 28.
    while (roster.size < target) roster.add(people[Math.floor(rnd() * (rnd() < 0.85 ? 28 : 40))].id);
    for (const u of roster) await q(`insert into game_players values ($1,$2)`, [id, u]);
    if (roster.size === 4) await q(`insert into notifications (user_id, game_id, type, created_at) values ($1,$2,'game_full',$3)`, [org.id, id, iso(created + (2 + rnd() * 40) * H)]);
    if (rnd() < 0.5) await q(`insert into messages (game_id, user_id, body, created_at) values ($1,$2,'see you there',$3)`, [id, org.id, iso(created + H)]);
    if (!cancelled && gameTime < now && roster.size === 4 && rnd() < 0.6) {
      const { rows: [{ id: rid }] } = await q(`insert into match_results (game_id, submitted_by, status, winning_team, confirmed_at) values ($1,$2,'confirmed',1,$3) returning id`, [id, org.id, iso(gameTime + 2 * H)]);
      let t = 0;
      for (const u of roster) await q(`insert into match_result_participants values ($1,$2,$3,$4)`, [rid, u, (t++ % 2) + 1, rnd() > 0.04]);
    }
  }
}
// Two repeat late leavers, through the real trigger.
const soon = [];
for (let i = 0; i < 4; i++) {
  const { rows: [{ id }] } = await q(
    `insert into games (created_by, created_at, game_time, venue, location, skill_level) values ($1, now() - interval '2 days', now() + make_interval(hours => $2::int), 'Riverside Padel', 'Ringsend', 'Intermediate') returning id`,
    [people[1].id, 5 + i * 4],
  );
  soon.push(id);
}
for (const [who, list] of [[people[7], soon.slice(0, 3)], [people[9], soon.slice(3)]]) {
  for (const g of list) {
    await q(`insert into game_players values ($1,$2)`, [g, who.id]);
    await q(`delete from game_players where game_id=$1 and user_id=$2`, [g, who.id]);
  }
}
// people[9] also missed a game.
const { rows: [{ id: lastRes }] } = await q(`select max(id) as id from match_results`);
await q(`insert into match_result_participants values ($1, $2, 1, false)`, [lastRes, people[9].id]);
// A crowd of beginners with hardly any beginner games: should be flagged.
for (let i = 0; i < 9; i++) {
  const id = `30000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
  await q(`insert into auth.users values ($1, $2, now() - interval '20 days')`, [id, `b${i}@example.test`]);
  await q(`insert into profiles (id, name, skill_level) values ($1, $2, 'Beginner')`, [id, `Beginner ${i + 1}`]);
}
// A player leaving a game that was already cancelled isn't a late cancellation.
await q(`update games set status = 'cancelled' where id = $1`, [soon[2]]);
await q(`insert into game_players values ($1,$2)`, [soon[2], people[12].id]);
await q(`delete from game_players where game_id=$1 and user_id=$2`, [soon[2], people[12].id]);
// Invites, link opens, reports, launch list.
for (let i = 0; i < 14; i++) await q(`insert into invite_events (kind, inviter_id, created_at) values ('sent', $1, $2)`, [people[i % 4].id, iso(now - i * 2 * D)]);
for (let i = 0; i < 6; i++) await q(`insert into invite_events (kind, inviter_id, invitee_id, created_at) values ('accepted', $1, $2, $3)`, [people[i % 3].id, people[30 + i].id, iso(now - i * 3 * D)]);
for (let i = 0; i < 25; i++) await q(`insert into link_opens (game_id, created_at) values ((select min(id) from games), $1)`, [iso(now - i * 1.5 * D)]);
await ex(`insert into reports (status) values ('open'), ('open'), ('reviewing'), ('closed')`);
for (let i = 0; i < 12; i++) await q(`insert into launch_signups (email, created_at) values ($1, $2)`, [`fan${i}@example.test`, iso(now - i * 4 * D)]);

// ── checks ──
const as = async (u) => { await ex(`reset role; set test.uid='${u}'; set role authenticated`); };
await as(people[5].id);
try { await q(`select admin_dashboard('week')`); console.log("NON-ADMIN GOT IN: BAD"); } catch (e) { console.log("non-admin:", e.message); }
try { await q(`select * from admin_launch_signups()`); console.log("NON-ADMIN GOT LIST: BAD"); } catch (e) { console.log("non-admin list:", e.message); }
{ const r = await q(`select count(*)::int n from invite_events`); console.log("rows of invite_events a player can see:", r.rows[0].n); }
{ const r = await q(`select count(*)::int n from game_leaves`); console.log("rows of game_leaves a player can see:", r.rows[0].n); }
await as(people[0].id);
for (const range of ["week", "4weeks", "all"]) {
  const { rows: [{ admin_dashboard: d }] } = await q(`select admin_dashboard($1)`, [range]);
  fs.writeFileSync(`${repo}/tests/e2e/fixtures/dashboard-${range}.json`, JSON.stringify(d, null, 2));
  console.log(`\n== ${range} (demo games made: ${gamesMade})`);
  console.log(" working:", JSON.stringify(d.working));
  console.log(" filling:", JSON.stringify({ ...d.filling, created_grid: d.filling.created_grid.length + " cells", filled_grid: d.filling.filled_grid.length + " cells" }));
  console.log(" funnel:", JSON.stringify(d.funnel), " results:", JSON.stringify(d.results));
  console.log(" reliability:", JSON.stringify({ ...d.reliability, repeat_offenders: d.reliability.repeat_offenders.map((r) => `${r.name} ${r.no_shows}+${r.late}`) }));
  console.log(" word of mouth:", JSON.stringify({ ...d.word_of_mouth, top_inviters: d.word_of_mouth.top_inviters.map((t) => `${t.name}:${t.accepted}`) }));
  console.log(" levels:", JSON.stringify(d.where_who.levels));
  console.log(" clubs:", d.where_who.clubs.map((c) => `${c.venue}:${c.games}`).join(", "), "| organisers:", d.organisers.length, "| safety:", JSON.stringify(d.safety), "| launch:", JSON.stringify(d.launch_list));
}
const { rows: list } = await q(`select * from admin_launch_signups()`);
console.log("\nadmin launch-list rows:", list.length);
await ex(`reset role`);
const { rows: [{ n }] } = await q(`select count(*)::int n from games g where status <> 'cancelled' and game_time >= now() - interval '7 days' and game_time < now() and (select count(*) from game_players gp where gp.game_id = g.id) >= 2`);
console.log("hand count, games played this week:", n);
const { rows: [{ n: leaves }] } = await q(`select count(*)::int n from game_leaves`);
console.log("late leaves logged by the trigger:", leaves);
await q(`update games set status='cancelled' where id=(select max(id) from games where status='active')`);
const { rows: [s] } = await q(`select cancelled_at is not null as stamped from games where id=(select max(id) from games where status='cancelled')`);
console.log("cancel time stamped:", s.stamped);
// A game deleted outright doesn't count as its players leaving.
const before = (await q(`select count(*)::int n from game_leaves`)).rows[0].n;
const { rows: [{ id: gid }] } = await q(`select max(id) as id from games where game_time > now()`);
await q(`delete from game_players where game_id = $1`, [gid]).catch(() => {});
await q(`delete from games where id = $1`, [gid]);
console.log("leaves logged when a whole game's roster is cleared then deleted (should only be its players, once):", (await q(`select count(*)::int n from game_leaves`)).rows[0].n - before);
