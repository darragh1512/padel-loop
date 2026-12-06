// Phone-size screenshots of the main screens, for checking changes by eye.
// Fills the stand-in database with made-up players and games (and a few of the
// real Dublin venues), opens each screen at iPhone size, and saves pictures.
//
//   node tests/e2e/build.mjs                          (once: a build using the stand-in)
//   node tests/e2e/phone-shots.mjs docs/screenshots/2026-12-06/after
//
// Like the screen tests, Chrome may only talk to this computer.

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { PASSWORD } from "./flows.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const OUT = resolve(root, process.argv[2] ?? "docs/screenshots/latest");
const FAKE = "http://127.0.0.1:3199";
const APP = "http://127.0.0.1:3210";
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(",")) : null;

const children = [];
function start(cmd, args, ready) {
  return new Promise((res, rej) => {
    const child = spawn(cmd, args, { cwd: root, shell: process.platform === "win32" });
    children.push(child);
    let log = "";
    const onData = (d) => {
      log += d;
      if (ready.test(log)) res();
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => rej(new Error(`${cmd} exited (${code}): ${log.slice(-1500)}`)));
  });
}
function stopAll() {
  for (const c of children) spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
}
process.on("exit", stopAll);
const post = (path, body) =>
  fetch(`${FAKE}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

// ── the made-up world ──
const at = (days, hour, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};
const people = [
  ["Aoife Byrne", 3.6, 14], ["Cian Walsh", 4.4, 30], ["Niamh Kelly", 3.4, 9], ["Darragh Nolan", 3.8, 12],
  ["Saoirse Ryan", 2.3, 4], ["Eoin Murphy", 4.6, 25], ["Clodagh Doyle", 1.5, 0], ["Tomás Brennan", 3.5, 18],
].map(([name, level, matches], i) => ({
  id: `10000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  email: `demo${i + 1}@example.test`,
  name,
  level,
  matches,
}));
const newbie = { id: "10000000-0000-4000-8000-000000000099", email: "new@example.test", name: "Ruth Quinn" };
const me = people[0];
const P = (i) => people[i].id;

// Real venues, from supabase/migrations/20261206110000_venues.sql.
const venues = [
  { id: 1, slug: "house-of-padel", name: "House of Padel", address: "5 Old Belgard Road, Cookstown, Dublin 24, D24 WD00", area: "Tallaght", latitude: 53.2965, longitude: -6.3745, courts: 4, setting: "indoor", members_only: false, website: "https://www.houseofpadel.co/" },
  { id: 2, slug: "ob-padel", name: "OB Padel", address: "Old Belvedere RFC, 28a Anglesea Road, Ballsbridge, Dublin 4, D04 HF60", area: "Ballsbridge", latitude: 53.324, longitude: -6.229, courts: 3, setting: "indoor", members_only: false, website: "https://playtomic.com/clubs/ob-padel" },
  { id: 3, slug: "bushy-park", name: "Bushy Park Tennis & Padel Club", address: "Bushy Park, Terenure, Dublin 6W", area: "Terenure", latitude: 53.311, longitude: -6.27, courts: 4, setting: "outdoor", members_only: false, website: "https://www.bushytennispadel.ie/" },
  { id: 4, slug: "halpenny-padel", name: "Halpenny Padel", address: "Halpenny Golf Driving Range, Cloghran Road, Co. Dublin, K67 W611", area: "Dublin Airport", latitude: 53.438, longitude: -6.228, courts: 4, setting: "outdoor", members_only: false, website: "https://playtomic.com/clubs/halpenny-padel-club" },
  { id: 5, slug: "leopardstown-golf-padel", name: "Leopardstown Golf Padel Range", address: "Leopardstown Golf Centre, Foxrock, Dublin 18, D18 R8K1", area: "Leopardstown", latitude: 53.27, longitude: -6.189, courts: 4, setting: "outdoor", members_only: false, website: "https://playtomic.com/clubs/leopardstown-golf-padel-range" },
].map((v) => ({ ...v, location_checked: false, source_url: "https://openplay.ie/pages/padel-dublin" }));
const venueById = new Map(venues.map((v) => [v.id, v]));

let gid = 100;
const games = [], roster = [];
function addGame(days, hour, venueId, [min, max], organiser, players, extra = {}) {
  const id = gid++;
  const v = venueById.get(venueId);
  games.push({
    id, venue: v.name, location: v.area, venue_id: v.id, game_time: at(days, hour, extra.minute ?? 0),
    skill_level: "Intermediate", level_min: min, level_max: max, is_competitive: extra.friendly ? false : true,
    max_players: 4, created_by: P(organiser), status: "active", guest_count: 0,
    price_per_player: extra.price ?? 12, duration_mins: 90, court_number: extra.court ?? null,
  });
  for (const p of players) roster.push({ game_id: id, user_id: P(p) });
  return id;
}
const myNext = addGame(1, 19, 2, [3, 4], 2, [2, 0, 3], { court: "3" });
addGame(0, 20, 3, [3, 4.5], 5, [5, 7], { price: 11, minute: 30 });
addGame(1, 18, 1, [4, 5.5], 1, [1, 5], { price: 14 });
addGame(2, 9, 4, [1, 2.5], 6, [6], { price: 10, friendly: true });
addGame(2, 19, 5, [3, 4], 4, [4, 7], { minute: 30 });
addGame(3, 7, 2, [3, 4], 7, [7, 3, 2]);
const pastGame = addGame(-2, 19, 2, [3, 4], 0, [0, 2, 3, 7]);

const results = [{ id: 900, game_id: pastGame, status: "confirmed", winning_team: 1, confirmed_at: at(-2, 21), counts_for_rating: true }];
const parts = [[0, 1, 0.09], [3, 1, 0.08], [2, 2, -0.08], [7, 2, -0.09]].map(([p, team, change]) => ({ result_id: 900, user_id: P(p), team, attended: true, level_change: change }));
const sets = [[6, 4], [6, 3]].map(([a, b], s) => ({ result_id: 900, set_number: s + 1, team1_games: a, team2_games: b }));

function seedAll(extra = {}) {
  return post("/__seed", {
    users: [...people, newbie].map((p) => ({ id: p.id, email: p.email, password: PASSWORD })),
    profiles: [
      ...people.map((p, i) => ({
        id: p.id, name: p.name, level: p.level, level_matches: p.matches, level_source: "results",
        skill_level: "Intermediate", home_club: venues[i % 5].name, home_area: venues[i % 5].area,
        onboarded_at: new Date().toISOString(),
        bio: i === 0 ? "Left side, big on lobs. Usually free weeknights after 7." : null,
      })),
      { id: newbie.id, name: newbie.name, level: null, level_matches: 0, onboarded_at: null },
    ],
    venues, games, game_players: roster, match_results: results, match_result_participants: parts, match_result_sets: sets,
    connections: [1, 2, 3, 5, 7].map((p) => ({ requester_id: me.id, addressee_id: P(p), status: "accepted" })),
    ...extra,
  });
}

await start("node", [join(here, "fake-supabase.mjs"), "3199"], /listening/);
await start("npx", ["next", "start", "-p", "3210", "-H", "127.0.0.1"], /Ready|Local:/);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
async function session(who, { located = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    locale: "en-IE", timezoneId: "Europe/Dublin",
  });
  await context.route("**/*", (route) => (["127.0.0.1", "localhost"].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort()));
  await context.addInitScript(() => {
    const s = document.createElement("style");
    s.textContent = "*{caret-color:transparent!important}";
    document.addEventListener("DOMContentLoaded", () => document.head.appendChild(s));
  });
  if (located) {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 53.3205, longitude: -6.2655 }); // Rathmines
  }
  const page = await context.newPage();
  if (who) {
    await page.goto(`${APP}/login`);
    await page.getByPlaceholder("you@example.com").fill(who.email);
    await page.getByPlaceholder("Your password").fill(PASSWORD);
    await page.getByRole("button", { name: "Log In" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  }
  return { context, page };
}
async function shot(page, name, { full = false } = {}) {
  if (ONLY && !ONLY.has(name)) return;
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: full });
  console.log(`saved ${name}.png`);
}
const go = async (page, path) => {
  await page.goto(`${APP}${path}`);
};

await post("/__reset", {});
await seedAll();

{
  const { context, page } = await session(me, { located: true });
  await go(page, "/");
  await shot(page, "01-home");
  await shot(page, "01b-home-full", { full: true });
  await go(page, "/discover");
  await shot(page, "02-discover-ask-location");
  await page.getByRole("button", { name: "Use My Location" }).click().catch(() => {});
  await page.getByRole("button", { name: "Nearest First" }).click().catch(() => {});
  await shot(page, "03-discover-nearest");
  await go(page, `/games/${myNext}`);
  await shot(page, "04-game");
  await go(page, `/players/${me.id}`);
  await shot(page, "05-profile");
  await go(page, "/leaderboard");
  await shot(page, "06-leaderboard");
  await go(page, "/venues/ob-padel");
  await shot(page, "07-venue", { full: true });
  await go(page, "/create");
  await page.getByRole("button", { name: /^Club/ }).click().catch(() => {});
  await page.getByPlaceholder("Required").first().fill("").catch(() => {});
  await shot(page, "08-create-club");
  await page.getByRole("button", { name: /OB Padel/ }).click().catch(() => {});
  await shot(page, "09-create-form");
  await go(page, `/games/${pastGame}`);
  await page.getByText("Match Result").first().evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 200)).catch(() => {});
  await shot(page, "10-result");
  await go(page, "/my-games");
  await shot(page, "11-my-games");
  await context.close();
}
{
  const { context, page } = await session(newbie);
  await go(page, "/welcome");
  await shot(page, "12-welcome-level");
  await go(page, `/players/${newbie.id}`);
  await shot(page, "13-profile-no-level");
  await go(page, "/");
  await shot(page, "14-home-new-player");
  await context.close();
}
{
  // An empty app: nothing posted yet.
  await post("/__reset", {});
  await seedAll({ games: [], game_players: [], match_results: [], match_result_participants: [], match_result_sets: [] });
  const { context, page } = await session(me);
  await go(page, "/discover");
  await shot(page, "15-discover-empty");
  await go(page, "/my-games");
  await shot(page, "16-my-games-empty");
  await context.close();
}
{
  const { context, page } = await session(null);
  await go(page, "/landing");
  await shot(page, "17-landing");
  await go(page, "/login");
  await shot(page, "18-login");
  await context.close();
}
await browser.close();
stopAll();
process.exit(0);
