// Phone-size pictures of the three modes (Everyday, Social, Competitive) and
// frame-by-frame sequences plus screen recordings of every new animation.
// Uses the stand-in database and made-up players only.
//
//   node tests/e2e/build.mjs
//   node tests/e2e/phone-shots-modes.mjs docs/screenshots/2026-12-07
//
// Writes into <folder>/modes/ (pictures, side-by-side) and <folder>/motion/
// (one strip of frames per animation, slowed to a tenth of real speed so each
// frame is a real moment of it).

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { PASSWORD } from "./flows.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const BASE = resolve(root, process.argv[2] ?? "docs/screenshots/2026-12-07");
const MODES = join(BASE, "modes");
const MOTION = join(BASE, "motion");
const FAKE = "http://127.0.0.1:3199";
const APP = "http://127.0.0.1:3210";
const ONLY = process.argv[3] ?? null; // run one part: modes | motion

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
const hoursAgo = (n) => new Date(Date.now() - n * 36e5).toISOString();
const names = ["Aoife Byrne", "Cian Walsh", "Niamh Kelly", "Darragh Nolan", "Saoirse Ryan", "Eoin Murphy", "Clodagh Doyle", "Tomás Brennan"];
const people = names.map((name, i) => ({
  id: `40000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  email: `modes-${i + 1}@example.test`,
  name,
  level: [3.6, 4.4, 3.4, 3.8, 2.3, 4.6, 1.5, 3.5][i],
}));
const me = people[0];
const P = (i) => people[i].id;
const short = (i) => {
  const [f, l] = names[i].split(" ");
  return `${f} ${l[0]}`;
};
const venues = [{ id: 1, slug: "house-of-padel", name: "House of Padel", address: "Dublin 24", area: "Tallaght", latitude: 53.2965, longitude: -6.3745, courts: 4, setting: "indoor", members_only: false }];

// Games. 800: the side-by-side game (2 of 4, upcoming). 801: 2 of 4, for
// joining. 802: 3 of 4, joining fills it. 803: competitive twin of 800.
// 804: played, everyday, I won. 805: played, competitive, I won and went up.
// 806: I'm in, having been on the waiting list.
const game = (id, extra) => ({
  id, venue: "House of Padel", location: "Tallaght", venue_id: 1, game_time: days(2), created_at: days(-2),
  skill_level: "Intermediate", level_min: 3, level_max: 4.5, is_competitive: false, max_players: 4,
  created_by: P(1), status: "active", guest_count: 0, duration_mins: 90, price_per_player: 12, ...extra,
});
const games = [
  game(800, {}),
  game(801, { game_time: days(3) }),
  game(802, { game_time: days(4) }),
  game(803, { is_competitive: true, game_time: days(5) }),
  game(804, { game_time: hoursAgo(5) }),
  game(805, { game_time: hoursAgo(4), is_competitive: true }),
  game(806, { game_time: days(6) }),
];
const roster = [
  ...[1, 2].map((p) => ({ game_id: 800, user_id: P(p) })),
  ...[1, 2].map((p) => ({ game_id: 801, user_id: P(p) })),
  ...[1, 2, 3].map((p) => ({ game_id: 802, user_id: P(p) })),
  ...[1, 2].map((p) => ({ game_id: 803, user_id: P(p) })),
  ...[0, 1, 2, 3].map((p) => ({ game_id: 804, user_id: P(p) })),
  ...[0, 1, 2, 3].map((p) => ({ game_id: 805, user_id: P(p) })),
  ...[1, 2, 0].map((p) => ({ game_id: 806, user_id: P(p) })),
];
const result = (id, gameId, changes) => ({
  match_results: { id, game_id: gameId, submitted_by: P(1), status: "confirmed", confirmed_at: hoursAgo(1), winning_team: 1, counts_for_rating: true },
  parts: [[0, 1], [3, 1], [1, 2], [2, 2]].map(([i, team]) => ({ result_id: id, user_id: P(i), team, confirmation: "confirmed", level_change: changes?.[i] ?? null })),
  sets: [
    { result_id: id, set_number: 1, team1_games: 6, team2_games: 4 },
    { result_id: id, set_number: 2, team1_games: 7, team2_games: 5 },
  ],
});
const r804 = result(9804, 804, null);
const r805 = result(9805, 805, { 0: 0.06, 3: 0.05, 1: -0.05, 2: -0.04 });

// Social night 870: friendly Americano, live, me on court 1 and winning.
// 871: finished, for the results card and its stamp.
const four = [0, 3, 1, 2];
const eventPlayers = (eventId, base, idx) => idx.map((i, k) => ({ id: base + k, event_id: eventId, name: short(i), user_id: P(i), level: people[i].level, status: "in", joined_round: 0 }));
const ev = (id, extra) => ({ id, format: "americano", organiser_id: P(5), venue_id: 1, venue_name: "House of Padel", starts_at: days(0), courts: 1, max_players: 32, scoring: "points", points_per_match: 24, minutes_per_match: null, play_type: "friendly", ...extra });

async function seed(extra = {}) {
  await post("/__reset", {});
  await post("/__seed", {
    users: people.map((p) => ({ id: p.id, email: p.email, password: PASSWORD })),
    profiles: people.map((p, i) => ({ id: p.id, name: p.name, level: p.level, level_matches: 10, level_source: "results", skill_level: "Intermediate", onboarded_at: days(-60), created_at: days(-i * 3 - 1) })),
    venues,
    games,
    game_players: roster,
    match_results: [r804.match_results, r805.match_results],
    match_result_participants: [...r804.parts, ...r805.parts],
    match_result_sets: [...r804.sets, ...r805.sets],
    events: [
      ev(870, { title: "Thursday Americano", status: "live", current_round: 1 }),
      ev(871, { title: "Friday Mexicano", format: "mexicano", status: "finished", current_round: 1, courts: 2 }),
    ],
    event_players: [...eventPlayers(870, 870, four), ...eventPlayers(871, 880, [0, 1, 2, 3, 4, 5, 6, 7])],
    event_rounds: [{ event_id: 870, round: 1, sitting_out: [] }, { event_id: 871, round: 1, sitting_out: [] }],
    event_matches: [
      { id: 970, event_id: 870, round: 1, court: 1, team1_a: 870, team1_b: 871, team2_a: 872, team2_b: 873, score1: 15, score2: 9 },
      { id: 971, event_id: 871, round: 1, court: 1, team1_a: 880, team1_b: 881, team2_a: 882, team2_b: 883, score1: 15, score2: 9 },
      { id: 972, event_id: 871, round: 1, court: 2, team1_a: 884, team1_b: 885, team2_a: 886, team2_b: 887, score1: 13, score2: 11 },
    ],
    ...extra,
  });
}

await start("node", [join(here, "fake-supabase.mjs"), "3199"], /listening/);
await start("npx", ["next", "start", "-p", "3210", "-H", "127.0.0.1"], /Ready|Local:/);
mkdirSync(MODES, { recursive: true });
mkdirSync(MOTION, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const VIEW = { width: 402, height: 874 };
async function session(who, extra = {}) {
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "en-IE", timezoneId: "Europe/Dublin", ...extra });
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
const go = (page, path) => page.goto(`${APP}${path}`);
async function settle(page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(900);
}
async function shot(page, dir, name, opts = {}) {
  await settle(page);
  const path = join(dir, `${name}.png`);
  await page.screenshot({ path, ...opts });
  console.log(`saved ${name}.png`);
  return path;
}
// Force a mode onto a page that is showing (for the side-by-side only).
async function forceMode(page, mode) {
  await page.evaluate((m) => {
    for (const el of [document.documentElement, ...document.querySelectorAll("main.ios")]) {
      if (m === "everyday") delete el.dataset.mode;
      else el.dataset.mode = m;
    }
  }, mode);
  await page.waitForTimeout(300);
}
// Lay pictures side by side with a caption under each, as one PNG.
async function sideBySide(name, items) {
  const { context, page } = await session(null, { viewport: { width: 402 * items.length + 24 * (items.length + 1), height: 960 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
  const imgs = items.map(({ path, label }) => `<figure><img src="data:image/png;base64,${readFileSync(path).toString("base64")}"><figcaption>${label}</figcaption></figure>`).join("");
  await page.setContent(`<style>body{margin:0;padding:24px;display:flex;gap:24px;background:#d9d9de;font:600 20px -apple-system,Segoe UI,sans-serif}figure{margin:0}img{width:402px;height:874px;border-radius:28px;display:block;box-shadow:0 10px 30px rgb(0 0 0/.18)}figcaption{text-align:center;margin-top:14px;color:#1c1c1e}</style>${imgs}`);
  await page.screenshot({ path: join(MODES, `${name}.png`), fullPage: true });
  console.log(`saved ${name}.png`);
  await context.close();
}

// A strip of frames of one animation. Animations run at a tenth of real speed
// (Chrome's animation clock), so frames `every` ms apart in real time are
// `every / 10` ms apart in the animation.
async function sequence(page, name, { clip, trigger, ready, frames = 10, every = 450, before = 1 }) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0.1 });
  const shots = [];
  let box = typeof clip === "function" ? await clip() : clip;
  for (let i = 0; i < before; i++) shots.push(await page.screenshot({ clip: box }));
  await trigger();
  // A reload resets Chrome's slow motion: set it again at once, before the
  // moment (which waits for data) can start.
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0.1 });
  if (ready) await ready();
  if (typeof clip === "function") box = await clip(); // the page may have reloaded or scrolled
  for (let i = 0; i < frames; i++) {
    await page.waitForTimeout(every);
    shots.push(await page.screenshot({ clip: box }));
  }
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 });
  // Compose into one strip, left to right, with the animation time under each.
  const { context: c2, page: p2 } = await session(null, { viewport: { width: 1200, height: 400 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
  const step = every / 10;
  const cells = shots
    .map((b, i) => `<figure><img src="data:image/png;base64,${b.toString("base64")}"><figcaption>${i < before ? "before" : `${Math.round((i - before + 1) * step)} ms`}</figcaption></figure>`)
    .join("");
  const w = Math.min(260, Math.round(box.width));
  await p2.setContent(`<style>body{margin:0;padding:16px;display:flex;flex-wrap:wrap;gap:10px;background:#e5e5ea;font:500 13px -apple-system,Segoe UI,sans-serif;width:${(w + 10) * 6 + 22}px}figure{margin:0}img{width:${w}px;display:block;border-radius:10px}figcaption{text-align:center;margin-top:4px;color:#3c3c43}</style>${cells}`);
  await p2.screenshot({ path: join(MOTION, `${name}.png`), fullPage: true });
  console.log(`saved motion/${name}.png`);
  await c2.close();
}
const headClip = { x: 0, y: 0, width: 402, height: 260 };

// ── 1. The three modes ────────────────────────────────────────────────────
if (!ONLY || ONLY === "modes") {
  await seed();
  for (const scheme of ["light", "dark"]) {
    const { context, page } = await session(me, { colorScheme: scheme });
    const shots = [];
    await go(page, "/games/800");
    await page.getByText("House of Padel").first().waitFor();
    for (const mode of ["everyday", "social", "competitive"]) {
      await forceMode(page, mode);
      shots.push({ path: await shot(page, MODES, `game-800-${mode}-${scheme}`), label: `${mode[0].toUpperCase()}${mode.slice(1)}` });
    }
    await sideBySide(`same-game-three-modes-${scheme}`, shots);

    // Each mode where it really appears.
    await go(page, "/games/800");
    await shot(page, MODES, `real-everyday-game-${scheme}`);
    await go(page, "/games/803");
    await shot(page, MODES, `real-competitive-game-${scheme}`);
    await go(page, "/games/805");
    await page.getByText("You Won").scrollIntoViewIfNeeded();
    await shot(page, MODES, `real-competitive-result-${scheme}`);
    await go(page, "/events/870");
    await page.getByText("Court 1").first().waitFor();
    await shot(page, MODES, `real-social-night-court-${scheme}`);
    await go(page, "/events/871");
    await page.locator(".ios-results-card").waitFor();
    await shot(page, MODES, `real-social-night-results-${scheme}`);
    await go(page, "/discover");
    await page.getByText("House of Padel").first().waitFor();
    await shot(page, MODES, `real-everyday-discover-${scheme}`);
    await context.close();
  }
}

// ── 2. Motion: frame strips (slowed) and recordings (real speed) ───────────
if (!ONLY || ONLY === "motion") {
  // Join fills the court spot (and the ring).
  await seed();
  {
    const { context, page } = await session(me);
    await go(page, "/games/801");
    await page.getByRole("button", { name: /Join/ }).first().waitFor();
    await settle(page);
    await sequence(page, "01-join-fills-spot", { clip: headClip, frames: 8, every: 600, trigger: () => page.getByRole("button", { name: /Join/ }).first().click() });
    await context.close();
  }
  // Game full: the last spot fills, then the light passes.
  await seed();
  {
    const { context, page } = await session(me);
    await go(page, "/games/802");
    await page.getByRole("button", { name: /Join/ }).first().waitFor();
    await settle(page);
    await sequence(page, "02-game-full", { clip: headClip, frames: 12, every: 700, trigger: () => page.getByRole("button", { name: /Join/ }).first().click() });
    await context.close();
  }
  // Win confirmed: everyday chip, social stamp, competitive word.
  await seed();
  {
    const { context, page } = await session(me);
    const winClip = async () => {
      const b = await page.locator(".ios-board").first().boundingBox();
      return { x: 0, y: Math.max(0, b.y - 8), width: 402, height: Math.min(b.height + 16, 874 - Math.max(0, b.y - 8)) };
    };
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("pl-seen:")).forEach((k) => localStorage.removeItem(k)));
    await go(page, "/games/804");
    await page.getByText("You Won").waitFor({ timeout: 8000 }).catch(async (e) => {
      console.log("PAGE TEXT:", (await page.locator("main").innerText()).slice(0, 2000));
      throw e;
    });
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("pl-seen:")).forEach((k) => localStorage.removeItem(k)));
    await page.getByText("You Won").scrollIntoViewIfNeeded();
    await sequence(page, "03a-win-everyday", { clip: winClip, frames: 7, every: 450, trigger: () => page.reload({ waitUntil: "commit" }), ready: () => page.locator(".ios-board").first().evaluate((el) => el.scrollIntoView({ block: "center" })) });
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("pl-seen:")).forEach((k) => localStorage.removeItem(k)));
    await go(page, "/events/870");
    await page.getByText("Court 1").first().waitFor();
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("pl-seen:")).forEach((k) => localStorage.removeItem(k)));
    const courtClip = async () => {
      const b = await page.locator(".ios-stub").first().boundingBox();
      return { x: 0, y: Math.max(0, b.y - 8), width: 402, height: 110 };
    };
    await sequence(page, "03b-win-social-stamp", { clip: courtClip, frames: 8, every: 450, trigger: () => page.reload({ waitUntil: "commit" }), ready: () => page.getByText("Court 1").first().waitFor() });
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("pl-seen:")).forEach((k) => localStorage.removeItem(k)));
    await go(page, "/events/871");
    await page.locator(".ios-results-card").waitFor();
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("pl-seen:")).forEach((k) => localStorage.removeItem(k)));
    const cardClip = async () => {
      const b = await page.locator(".ios-results-card").boundingBox();
      return { x: 0, y: b.y - 8, width: 402, height: 200 };
    };
    await sequence(page, "03c-results-stamp-social", { clip: cardClip, frames: 8, every: 600, trigger: () => page.reload({ waitUntil: "commit" }), ready: () => page.locator(".ios-results-card").waitFor() });
    // Competitive win and level up under the lights.
    await go(page, "/games/805");
    await page.getByText("You Won").waitFor();
    await page.getByText("You Won").scrollIntoViewIfNeeded();
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("pl-seen:")).forEach((k) => localStorage.removeItem(k)));
    await sequence(page, "04-win-and-level-up-competitive", { clip: winClip, frames: 10, every: 800, trigger: () => page.reload({ waitUntil: "commit" }), ready: () => page.locator(".ios-board").first().evaluate((el) => el.scrollIntoView({ block: "center" })) });
    await context.close();
  }
  // Promoted from the waiting list.
  await seed();
  {
    const { context, page } = await session(me);
    await go(page, "/discover");
    await page.evaluate(() => localStorage.setItem("pl-queued:806", "1"));
    const promoClip = { x: 0, y: 0, width: 402, height: 874 };
    await sequence(page, "05-promoted-from-waiting-list", { clip: promoClip, frames: 8, every: 600, trigger: () => page.goto(`${APP}/games/806`, { waitUntil: "commit" }), ready: () => page.getByText("A Spot Opened Up").waitFor() });
    await context.close();
  }
  // The switch into Competitive: Discover, then tap a competitive game.
  await seed();
  {
    const { context, page } = await session(me);
    await go(page, "/discover");
    await page.getByText("House of Padel").first().waitFor();
    await page.evaluate(() => sessionStorage.clear());
    await settle(page);
    const card = page.locator('a[href="/games/803"]').first();
    await card.scrollIntoViewIfNeeded();
    await sequence(page, "06-switch-into-competitive", { clip: { x: 0, y: 0, width: 402, height: 874 }, frames: 10, every: 1000, trigger: () => card.click() });
    await context.close();
  }
  // The rally: loading (Discover with a slow list), empty state, pull to refresh.
  await seed({ games: [], game_players: [] });
  {
    const { context, page } = await session(me);
    await go(page, "/discover");
    await page.getByText("No Open Games Right Now").waitFor();
    const emptyClip = async () => {
      const b = await page.locator(".ios-empty-court").boundingBox();
      return { x: b.x - 6, y: b.y - 6, width: 144, height: 80 };
    };
    await page.waitForTimeout(3500); // let the first two rallies finish
    await sequence(page, "07a-rally-empty-state", { clip: emptyClip, frames: 12, every: 1200, trigger: () => page.reload({ waitUntil: "commit" }), ready: () => page.getByText("No Open Games Right Now").waitFor() });
    // Loading: hold the games request for a moment.
    await context.route("**/rest/v1/games*", async (route) => {
      await new Promise((r) => setTimeout(r, 9000));
      await route.continue();
    });
    await page.evaluate(() => {
      // drop Discover's remembered list so it loads from scratch
      location.href = "/";
    });
    await page.waitForURL(`${APP}/`);
    const loadClip = { x: 0, y: 120, width: 402, height: 220 };
    await sequence(page, "07b-rally-loading", { clip: loadClip, frames: 12, every: 1200, trigger: () => page.goto(`${APP}/discover`, { waitUntil: "commit" }).then(() => page.waitForTimeout(100)) });
    await context.unroute("**/rest/v1/games*");
    await context.close();
  }
  await seed();
  {
    const { context, page } = await session(me);
    await go(page, "/discover");
    await page.getByText("House of Padel").first().waitFor();
    await settle(page);
    const cdp = await context.newCDPSession(page);
    const touch = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 200, y }] });
    await sequence(page, "07c-pull-to-refresh", {
      clip: { x: 0, y: 0, width: 402, height: 300 },
      frames: 10,
      every: 500,
      trigger: async () => {
        await touch("touchStart", 150);
        for (let y = 160; y <= 420; y += 20) await touch("touchMove", y);
        await touch("touchEnd", 420);
      },
    });
    await context.close();
  }

  // Real-speed screen recordings would need Playwright's video encoder
  // (ffmpeg), which isn't installed on this computer; the strips stand in.
  // Tidy any unnamed recordings left by a failed step.
  for (const f of readdirSync(MOTION)) if (/^[0-9a-f]{32}\.webm$/.test(f)) console.log(`unnamed recording left: ${f}`);
}

await browser.close();
process.exit(0);
