// App Store screenshots: fills the stand-in database with made-up players,
// clubs and games, opens the main screens in Chrome at Apple's iPhone sizes,
// and saves clean pictures.
//
//   node tests/e2e/build.mjs             (once: a build pointing at the stand-in)
//   node tests/e2e/screenshots.mjs       pictures land in store/screenshots/
//
// Everyone and everything in them is invented. Like the screen tests, Chrome
// may only talk to this computer.

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { PASSWORD } from "./flows.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.APP_ROOT ?? join(here, "..", "..");
const OUT = join(root, "store", "screenshots");
const FAKE = "http://127.0.0.1:3199";
const APP = "http://127.0.0.1:3210";

// Apple's two required iPhone sizes, as CSS size × 3.
const SIZES = [
  { name: "6.9in", width: 440, height: 956 }, // 1320 × 2868
  { name: "6.5in", width: 414, height: 896 }, // 1242 × 2688
];

const children = [];
function start(cmd, args, ready) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, shell: process.platform === "win32" });
    children.push(child);
    let log = "";
    const onData = (d) => {
      log += d;
      if (ready.test(log)) resolve();
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => reject(new Error(`${cmd} exited (${code}): ${log.slice(-1500)}`)));
  });
}
function stopAll() {
  for (const c of children) spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
}
process.on("exit", stopAll);

const post = (path, body) => fetch(`${FAKE}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

// ── the made-up world ───────────────────────────────────────────────────────
const H = 60 * 60 * 1000;
const at = (days, hour, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};
const names = [
  ["Aoife Byrne", "Intermediate"], ["Cian Walsh", "Advanced"], ["Niamh Kelly", "Intermediate"], ["Darragh Nolan", "Intermediate"],
  ["Saoirse Ryan", "Improver"], ["Eoin Murphy", "Advanced"], ["Clodagh Doyle", "Beginner"], ["Tomás Brennan", "Intermediate"],
  ["Róisín Daly", "Advanced"], ["Fionn Kavanagh", "Improver"], ["Ciara Lynch", "Intermediate"], ["Oisín Farrell", "Beginner"],
];
const people = names.map(([name, skill], i) => {
  const id = `10000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
  return { id, name, skill, email: `demo${i + 1}@example.test` };
});
const me = people[0];
const P = (i) => people[i].id;
const clubs = [
  ["Riverside Padel", "Ringsend"], ["Harbour Padel Club", "Dún Laoghaire"], ["Northside Padel", "Santry"],
  ["Parkview Padel", "Sandyford"], ["Liffey Padel Centre", "Islandbridge"],
];
let gid = 100;
const games = [], roster = [];
function addGame(days, hour, club, level, organiser, players, extra = {}) {
  const id = gid++;
  const [venue, location] = clubs[club];
  games.push({ id, venue, location, game_time: at(days, hour, extra.minute ?? 0), skill_level: level, max_players: 4, created_by: P(organiser), status: "active", guest_count: 0, price_per_player: extra.price ?? 12, duration_mins: 90, court_number: extra.court ?? null, ...extra.more });
  for (const p of players) roster.push({ game_id: id, user_id: P(p) });
  return id;
}
const myNext = addGame(1, 19, 0, "Intermediate", 2, [2, 0, 3], { price: 12, court: "3" });
addGame(0, 20, 1, "Intermediate", 5, [5, 7], { price: 11, minute: 30 });
addGame(1, 18, 3, "Advanced", 1, [1, 8, 5], { price: 14 });
addGame(2, 9, 2, "Beginner", 6, [6], { price: 10 });
addGame(2, 19, 4, "Improver", 4, [4, 9], { price: 12, minute: 30 });
addGame(3, 7, 0, "Intermediate", 10, [10, 3, 7], { price: 12 });
addGame(4, 20, 1, "Advanced", 8, [8], { price: 13 });
const pastGame = addGame(-2, 19, 0, "Intermediate", 0, [0, 2, 3, 7]);

const results = [], parts = [], sets = [];
let rid = 900;
const history = [[true, [6, 4], [6, 3]], [true, [7, 5], [6, 4]], [false, [4, 6], [6, 7]], [true, [6, 2], [6, 4]], [true, [6, 3], [3, 6], [6, 4]]];
history.forEach((h, i) => {
  const id = rid++;
  const game = i === 0 ? pastGame : 5000 + i;
  if (i > 0) games.push({ id: game, venue: clubs[i % 5][0], location: clubs[i % 5][1], game_time: at(-3 - i * 3, 19), skill_level: "Intermediate", max_players: 4, created_by: P(0), status: "active", guest_count: 0 });
  const won = h[0];
  results.push({ id, game_id: game, status: "confirmed", winning_team: won ? 1 : 2, confirmed_at: at(-2 - i * 3, 21), counts_for_rating: true });
  [[0, 1, 14 - i], [3, 1, 12], [2, 2, -12], [7, 2, -10]].forEach(([p, team, change]) =>
    parts.push({ result_id: id, user_id: P(p), team, attended: true, rating_change: p === 0 ? (won ? 14 - i : -11) : change }),
  );
  h.slice(1).forEach(([a, b], s) => sets.push({ result_id: id, set_number: s + 1, team1_games: a, team2_games: b }));
});

const messages = [
  [2, "Court 3 is booked for 7. See you all there!", -26],
  [3, "Brilliant. I'll bring a new tube of balls 🎾", -25],
  [0, "Perfect. Anyone want a lift from Ranelagh?", -24],
  [7, "I'm on the list for the next spot if anyone drops out", -6],
  [2, "One spot left, sharing the link in the club group now", -2],
].map(([p, body, mins], i) => ({ id: 3000 + i, game_id: myNext, user_id: P(p), body, created_at: new Date(Date.now() + mins * 60 * 1000).toISOString() }));

await start("node", [join(here, "fake-supabase.mjs"), "3199"], /listening/);
await start("npx", ["next", "start", "-p", "3210", "-H", "127.0.0.1"], /Ready|Local:/);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
for (const size of SIZES) {
  await post("/__reset", {});
  await post("/__seed", {
    users: people.map((p) => ({ id: p.id, email: p.email, password: PASSWORD })),
    profiles: people.map((p, i) => ({
      id: p.id, name: p.name, skill_level: p.skill, rating: [1086, 1172, 1041, 1012, 905, 1160, 812, 1030, 1144, 931, 1005, 796][i],
      // 0–7 levels, converted from those ratings the way the levels migration does.
      level: Math.round((3.5 + ([1086, 1172, 1041, 1012, 905, 1160, 812, 1030, 1144, 931, 1005, 796][i] - 1000) / 100) * 100) / 100,
      level_matches: [14, 30, 9, 12, 4, 25, 2, 18, 22, 6, 11, 3][i], level_source: "results",
      home_club: clubs[i % 5][0], home_area: clubs[i % 5][1], onboarded_at: new Date().toISOString(),
      bio: i === 0 ? "Left side, big on lobs. Usually free weeknights after 7." : null,
    })),
    games, game_players: roster, match_results: results, match_result_participants: parts, match_result_sets: sets, messages,
    connections: [1, 2, 3, 5, 7, 8].map((p) => ({ requester_id: me.id, addressee_id: P(p), status: "accepted" })),
  });
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "en-IE", timezoneId: "Europe/Dublin" });
  await context.route("**/*", (route) => (["127.0.0.1", "localhost"].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort()));
  const page = await context.newPage();
  await page.goto(`${APP}/login`);
  await page.getByPlaceholder("you@example.com").fill(me.email);
  await page.getByPlaceholder("Your password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log In" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  // Hide the text cursor so no screenshot catches it blinking.
  await context.addInitScript(() => {
    const s = document.createElement("style");
    s.textContent = "*{caret-color:transparent!important}";
    document.addEventListener("DOMContentLoaded", () => document.head.appendChild(s));
  });

  const shots = [
    ["1-discover", "/discover"],
    ["2-game", `/games/${myNext}`],
    ["3-home", "/"],
    ["4-chat", `/games/${myNext}/chat`],
    ["5-profile", `/players/${me.id}`],
    ["6-result", `/games/${pastGame}`],
    ["7-create", "/create"],
  ];
  for (const [name, path] of shots) {
    await page.goto(`${APP}${path}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1200); // let pictures and animations settle
    if (name === "6-result") {
      // Bring the scoreboard into view, with the court still showing above it.
      await page.getByText("Match Result").first().evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 260));
      await page.waitForTimeout(600);
    }
    if (name === "7-create") {
      await page.getByPlaceholder("Required").first().fill("Riverside Padel").catch(() => {});
      await page.getByPlaceholder("Required").nth(1).fill("Ringsend").catch(() => {});
      await page.getByRole("button", { name: "Done" }).click().catch(() => {});
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: join(OUT, `${size.name}-${name}.png`) });
    console.log(`saved ${size.name}-${name}.png`);
  }
  await context.close();
}
await browser.close();
stopAll();
process.exit(0);
