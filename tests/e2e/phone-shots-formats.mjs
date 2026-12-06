// Phone-size screenshots of the 6 December formats screens: social nights,
// leagues, ladders, tournaments, the team page and the founders' area. Uses
// the stand-in database and made-up players only.
//
//   node tests/e2e/build.mjs
//   node tests/e2e/phone-shots-formats.mjs docs/screenshots/2026-12-06-formats

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { PASSWORD } from "./flows.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const OUT = resolve(root, process.argv[2] ?? "docs/screenshots/formats");
const FAKE = "http://127.0.0.1:3199";
const APP = "http://127.0.0.1:3210";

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

const days = (n) => new Date(Date.now() + n * 864e5).toISOString();
const names = ["Aoife Byrne", "Cian Walsh", "Niamh Kelly", "Darragh Nolan", "Saoirse Ryan", "Eoin Murphy", "Clodagh Doyle", "Tomás Brennan", "Fiona Hayes", "Ronan Daly"];
const people = names.map((name, i) => ({
  id: `20000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  email: `fmt${i + 1}@example.test`,
  name,
  level: [3.6, 4.4, 3.4, 3.8, 2.3, 4.6, 1.5, 3.5, 3.1, 4.0][i],
}));
const me = people[0];
const P = (i) => people[i].id;
const short = (i) => {
  const [f, l] = names[i].split(" ");
  return `${f} ${l[0]}`;
};

const venues = [
  { id: 1, slug: "house-of-padel", name: "House of Padel", address: "Dublin 24", area: "Tallaght", latitude: 53.2965, longitude: -6.3745, courts: 4, setting: "indoor", members_only: false },
  { id: 2, slug: "ob-padel", name: "OB Padel", address: "Dublin 4", area: "Ballsbridge", latitude: 53.324, longitude: -6.229, courts: 3, setting: "indoor", members_only: false },
];

let gid = 300;
const games = [], roster = [];
for (let w = 0; w < 6; w++) {
  for (let k = 0; k < 2 + (w % 3); k++) {
    const id = gid++;
    const full = (w + k) % 3 !== 0;
    games.push({ id, venue: venues[k % 2].name, location: venues[k % 2].area, venue_id: venues[k % 2].id, game_time: days(-w * 7 - k), created_at: days(-w * 7 - k - 2), skill_level: "Intermediate", level_min: 3, level_max: 4, is_competitive: true, max_players: 4, created_by: P(k), status: "active", guest_count: 0, duration_mins: 90 });
    for (const p of full ? [k, k + 1, k + 2, k + 3] : [k, k + 1]) roster.push({ game_id: id, user_id: P(p % 10) });
  }
}

function seed(extra = {}) {
  return post("/__seed", {
    users: people.map((p) => ({ id: p.id, email: p.email, password: PASSWORD })),
    profiles: people.map((p, i) => ({ id: p.id, name: p.name, level: p.level, level_matches: 10, level_source: "results", skill_level: "Intermediate", onboarded_at: days(-60), created_at: days(-i * 3 - 1), is_admin: i === 0 })),
    venues,
    games,
    game_players: roster,
    connections: [1, 2, 3, 4, 5].map((p) => ({ requester_id: me.id, addressee_id: P(p), status: "accepted" })),
    ...extra,
  });
}

await start("node", [join(here, "fake-supabase.mjs"), "3199"], /listening/);
await start("npx", ["next", "start", "-p", "3210", "-H", "127.0.0.1"], /Ready|Local:/);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
async function session(who) {
  const context = await browser.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "en-IE", timezoneId: "Europe/Dublin" });
  await context.route("**/*", (route) => (["127.0.0.1", "localhost"].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort()));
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
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: full });
  console.log(`saved ${name}.png`);
}
const go = (page, path) => page.goto(`${APP}${path}`);

await post("/__reset", {});
await seed({
  events: [
    { id: 700, format: "americano", title: "Friday Americano", organiser_id: me.id, venue_id: 1, venue_name: "House of Padel", starts_at: days(0), courts: 2, max_players: 32, scoring: "points", points_per_match: 24, minutes_per_match: null, status: "open", current_round: 0 },
  ],
  event_players: Array.from({ length: 9 }, (_, i) => ({ id: 800 + i, event_id: 700, name: short(i), user_id: P(i), level: people[i].level, status: "in", joined_round: 0 })),
  leagues: [{ id: 50, name: "Tuesday League", organiser_id: me.id, mode: "pairs", starts_on: days(-1).slice(0, 10), weeks: 3, status: "active" }],
  league_entrants: [0, 2, 4, 6].map((i, k) => ({ id: 51 + k, league_id: 50, user_id: P(i), partner_id: P(i + 1), name: `${short(i)} & ${short(i + 1)}` })),
  ladders: [{ id: 60, name: "OB Ladder", organiser_id: P(1), mode: "individual", accept_hours: 72, inactive_days: 21 }],
  ladder_rungs: [1, 3, 5, 2, 0, 7].map((i, k) => ({ id: 61 + k, ladder_id: 60, user_id: P(i), name: short(i), position: k + 1, last_active_at: days(-2) })),
  tournaments: [
    { id: 80, name: "Winter Cup", organiser_id: me.id, venue_name: "OB Padel", starts_at: days(6), format: "knockout", max_pairs: 8, status: "entry" },
    { id: 90, name: "Spring Groups Cup", organiser_id: me.id, venue_name: "House of Padel", starts_at: days(1), format: "groups", max_pairs: 8, group_count: 2, status: "entry" },
  ],
  tournament_entries: [
    ...[1, 3, 5, 7, 8].map((i, k) => ({ id: 81 + k, tournament_id: 80, user_id: P(i), partner_name: ["Gus", "Mo", "Lia", "Ted", "Una"][k], name: `${short(i)} & ${["Gus", "Mo", "Lia", "Ted", "Una"][k]}`, level: people[i].level, status: "in" })),
    ...[0, 2, 4, 6].map((i, k) => ({ id: 91 + k, tournament_id: 90, user_id: P(i), partner_id: P(i + 1), name: `${short(i)} & ${short(i + 1)}`, level: (people[i].level + people[i + 1].level) / 2, status: "in" })),
  ],
  founder_access: [{ user_id: me.id, label: "Darragh" }],
  reports: [{ id: 1, reporter_id: P(2), reported_id: P(3), status: "open" }],
  corporate_enquiries: [
    { id: 1, company: "Acme Software", contact_name: "Sam Smith", email: "sam@acme.example", phone: null, team_size: 24, preferred_dates: "A Thursday in January", venue_preference: "Ballsbridge", package: "team_social", message: "Mixed levels, mostly beginners.", status: "new", created_at: days(-1) },
    { id: 2, company: "Liffey Bank", contact_name: "Jo Park", email: "jo@liffey.example", phone: "01 555 0100", team_size: 40, preferred_dates: "Spring", venue_preference: null, package: "season_league", message: null, status: "contacted", created_at: days(-5) },
  ],
});

{
  const { context, page } = await session(me);
  // Social nights
  await go(page, "/events/new");
  await shot(page, "01-social-night-new");
  await shot(page, "01b-social-night-new-full", { full: true });
  await go(page, "/events/700");
  await page.getByRole("button", { name: "Start Round 1" }).click();
  await page.getByText("Court 2").first().waitFor();
  await page.locator("section[aria-label='Court 1'] input.ios-score").first().fill("15");
  await page.locator("section[aria-label='Court 1']").getByRole("button", { name: "Save Score" }).click();
  await page.getByText("Waiting for 1 Score").waitFor();
  await shot(page, "02-social-night-round");
  await page.getByRole("button", { name: "Table" }).click();
  await shot(page, "03-social-night-table");
  await page.getByRole("button", { name: /Players/ }).click();
  await shot(page, "04-social-night-players");
  await page.getByRole("button", { name: /^Round 1/ }).click();
  await page.locator("section[aria-label='Court 2'] input.ios-score").first().fill("10");
  await page.locator("section[aria-label='Court 2']").getByRole("button", { name: "Save Score" }).click();
  await page.getByRole("button", { name: "Finish and Show Results" }).click();
  await page.locator(".ios-results-card").waitFor();
  await shot(page, "05-social-night-results", { full: true });
  await go(page, "/events");
  await shot(page, "06-social-nights-list");
  // Leagues and ladders
  await go(page, "/leagues");
  await shot(page, "07-leagues-hub");
  await go(page, "/leagues/new");
  await shot(page, "08-league-new");
  await go(page, "/leagues/50");
  await page.getByRole("button", { name: "Draw Fixtures" }).click();
  await page.getByText("Week 1").first().waitFor();
  await shot(page, "09-league", { full: true });
  await go(page, "/ladders/60");
  await shot(page, "10-ladder", { full: true });
  // Tournaments
  await go(page, "/tournaments/new");
  await shot(page, "11-tournament-new");
  await go(page, "/tournaments/80");
  await shot(page, "12-tournament-entries", { full: true });
  await page.getByRole("button", { name: "Make the Draw" }).click();
  await page.getByText("Semi-finals").waitFor();
  await page.getByRole("button", { name: "Enter Score" }).first().click();
  await page.locator("input.ios-score").nth(0).fill("6");
  await page.locator("input.ios-score").nth(1).fill("4");
  await page.getByRole("button", { name: "Save Score" }).click();
  await page.waitForTimeout(600);
  await shot(page, "13-tournament-bracket", { full: true });
  await go(page, "/tournaments/90");
  await page.getByRole("button", { name: "Draw the Groups" }).click();
  await page.getByText("Group A").waitFor();
  await shot(page, "14-tournament-groups", { full: true });
  // Founders' area
  await go(page, "/founders");
  await page.getByText("Fill Rate").waitFor();
  await shot(page, "15-founders");
  await shot(page, "15b-founders-full", { full: true });
  await context.close();
}
{
  const { context, page } = await session(people[4]);
  await go(page, "/founders");
  await page.getByText("isn’t approved").waitFor();
  await shot(page, "16-founders-refused");
  await context.close();
}
{
  const { context, page } = await session(null);
  await go(page, "/teams");
  await shot(page, "17-teams");
  await shot(page, "17b-teams-full", { full: true });
  await context.close();
}
{
  // Dark mode check of the dashboard charts.
  const context = await browser.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, isMobile: true, colorScheme: "dark", locale: "en-IE", timezoneId: "Europe/Dublin" });
  const page = await context.newPage();
  await page.goto(`${APP}/login`);
  await page.getByPlaceholder("you@example.com").fill(me.email);
  await page.getByPlaceholder("Your password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log In" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await go(page, "/founders");
  await page.getByText("Fill Rate").waitFor();
  await page.mouse.wheel(0, 500);
  await shot(page, "18-founders-dark");
  await context.close();
}
await browser.close();
stopAll();
process.exit(0);
