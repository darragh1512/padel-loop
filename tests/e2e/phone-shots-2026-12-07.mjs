// Phone-size screenshots of the 7 December screens: competitive social nights
// and tournaments, removing a player from a league or ladder, and company
// (corporate) nights. Uses the stand-in database and made-up players only.
//
//   node tests/e2e/build.mjs
//   node tests/e2e/phone-shots-2026-12-07.mjs docs/screenshots/2026-12-07

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { PASSWORD } from "./flows.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const OUT = resolve(root, process.argv[2] ?? "docs/screenshots/2026-12-07");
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
  id: `30000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  email: `dec7-${i + 1}@example.test`,
  name,
  level: [3.6, 4.4, 3.4, 3.8, 2.3, 4.6, 1.5, 3.5, 3.1, 4.0][i],
}));
const me = people[0];
const P = (i) => people[i].id;
const short = (i) => {
  const [f, l] = names[i].split(" ");
  return `${f} ${l[0]}`;
};
const venues = [{ id: 1, slug: "house-of-padel", name: "House of Padel", address: "Dublin 24", area: "Tallaght", latitude: 53.2965, longitude: -6.3745, courts: 4, setting: "indoor", members_only: false }];
const sorted = (a) => [...a].sort();
const LOGO_PATH = `${me.id}/logo-1-brightwater.png`;

await start("node", [join(here, "fake-supabase.mjs"), "3199"], /listening/);
await start("npx", ["next", "start", "-p", "3210", "-H", "127.0.0.1"], /Ready|Local:/);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
async function session(who, extra = {}) {
  const context = await browser.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "en-IE", timezoneId: "Europe/Dublin", ...extra });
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

// A made-up company's logo, drawn in the browser.
async function makeLogo(page) {
  const data = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = 320;
    const g = c.getContext("2d");
    g.fillStyle = "#0f766e";
    g.beginPath();
    g.moveTo(160, 20);
    g.bezierCurveTo(260, 140, 290, 200, 160, 300);
    g.bezierCurveTo(30, 200, 60, 140, 160, 20);
    g.fill();
    g.strokeStyle = "#fff";
    g.lineWidth = 18;
    g.beginPath();
    g.moveTo(95, 200);
    g.quadraticCurveTo(130, 170, 160, 200);
    g.quadraticCurveTo(190, 230, 225, 200);
    g.stroke();
    return c.toDataURL("image/png").split(",")[1];
  });
  return Buffer.from(data, "base64");
}

// Night 700: competitive, live, me on court 1 with 3 of 4 confirmed.
// Night 710: competitive, finished, a court still to confirm.
// Night 720: a company night, finished, with a logo. Night 725: company, open.
const four = [1, 2, 3, 0];
const eventPlayers = (eventId, base, idx) => idx.map((i, k) => ({ id: base + k, event_id: eventId, name: short(i), user_id: P(i), level: people[i].level, status: "in", joined_round: 0 }));
const ev = (id, extra) => ({ id, format: "americano", organiser_id: P(5), venue_id: 1, venue_name: "House of Padel", starts_at: days(0), courts: 2, max_players: 32, scoring: "points", points_per_match: 24, minutes_per_match: null, ...extra });

// League 50: individual, 8 players, week 1 played.
const lg = [0, 1, 2, 3, 4, 5, 6, 7];
const fixtures = [
  [1, [0, 1], [2, 3]], [1, [4, 5], [6, 7]],
  [2, [0, 2], [4, 6]], [2, [1, 3], [5, 7]],
  [3, [3, 4], [0, 7]], [3, [1, 2], [5, 6]],
].map(([week, t1, t2], i) => ({ id: 500 + i, league_id: 50, week, team1: sorted(t1.map(P)), team2: sorted(t2.map(P)), status: "scheduled", walkover_winner: null }));
const result = (id, t1, t2, g1, g2) => ({
  match_results: { id, game_id: id - 1000, submitted_by: me.id, status: "confirmed", confirmed_at: days(-3) },
  parts: [...t1.map((i) => [i, 1]), ...t2.map((i) => [i, 2])].map(([i, team]) => ({ result_id: id, user_id: P(i), team, confirmation: "confirmed" })),
  sets: [{ result_id: id, set_number: 1, team1_games: g1, team2_games: g2 }],
});
const r1 = result(5101, [0, 1], [2, 3], 6, 3);
const r2 = result(5102, [4, 5], [6, 7], 4, 6);

await post("/__reset", {});
await post("/__seed", {
  users: people.map((p) => ({ id: p.id, email: p.email, password: PASSWORD })),
  profiles: people.map((p, i) => ({ id: p.id, name: p.name, level: p.level, level_matches: 10, level_source: "results", skill_level: "Intermediate", onboarded_at: days(-60), created_at: days(-i * 3 - 1) })),
  venues,
  connections: [1, 2, 3, 4, 5].map((p) => ({ requester_id: me.id, addressee_id: P(p), status: "accepted" })),
  events: [
    ev(700, { title: "Thursday Americano", status: "live", current_round: 1, play_type: "competitive", courts: 1 }),
    ev(710, { title: "Wednesday Mexicano", format: "mexicano", status: "finished", current_round: 1, play_type: "competitive", courts: 1 }),
    ev(720, { title: "Christmas Americano", organiser_id: me.id, status: "finished", current_round: 1, courts: 2, is_corporate: true, company_name: "Brightwater Energy", company_logo_path: LOGO_PATH }),
    ev(725, { title: "January Team Night", organiser_id: me.id, status: "open", current_round: 0, starts_at: days(9), is_corporate: true, company_name: "Brightwater Energy", company_logo_path: LOGO_PATH }),
  ],
  event_players: [
    ...eventPlayers(700, 700, four),
    ...eventPlayers(710, 710, four),
    ...eventPlayers(720, 720, [0, 1, 2, 3, 4, 5, 6, 7]),
    ...eventPlayers(725, 730, [0, 1, 2, 3, 4, 5, 6, 7]),
  ],
  event_rounds: [{ event_id: 700, round: 1, sitting_out: [] }, { event_id: 710, round: 1, sitting_out: [] }, { event_id: 720, round: 1, sitting_out: [] }],
  event_matches: [
    { id: 900, event_id: 700, round: 1, court: 1, team1_a: 700, team1_b: 703, team2_a: 701, team2_b: 702, score1: 15, score2: 9, level_state: "waiting" },
    { id: 910, event_id: 710, round: 1, court: 1, team1_a: 710, team1_b: 713, team2_a: 711, team2_b: 712, score1: 11, score2: 13, level_state: "waiting" },
    { id: 920, event_id: 720, round: 1, court: 1, team1_a: 720, team1_b: 721, team2_a: 722, team2_b: 723, score1: 15, score2: 9 },
    { id: 921, event_id: 720, round: 1, court: 2, team1_a: 724, team1_b: 725, team2_a: 726, team2_b: 727, score1: 13, score2: 11 },
  ],
  event_score_entries: [
    ...[1, 2, 3].map((i) => ({ match_id: 900, user_id: P(i), score1: 15, score2: 9, level_change: null })),
    ...[1, 2].map((i) => ({ match_id: 910, user_id: P(i), score1: 11, score2: 13, level_change: null })),
  ],
  tournaments: [{ id: 95, name: "Autumn Cup", organiser_id: P(5), venue_name: "House of Padel", starts_at: days(-1), format: "knockout", max_pairs: 4, status: "finished", play_type: "competitive" }],
  tournament_entries: [
    { id: 96, tournament_id: 95, user_id: P(1), partner_id: P(2), name: `${short(1)} & ${short(2)}`, status: "in", level: 3.9 },
    { id: 97, tournament_id: 95, user_id: P(3), partner_id: me.id, name: `${short(3)} & ${short(0)}`, status: "in", level: 3.7 },
  ],
  tournament_matches: [{ id: 98, tournament_id: 95, stage: "knockout", group_no: 0, round: 1, slot: 0, entry1: 96, entry2: 97, score1: 6, score2: 4, winner: 96, level_state: "waiting" }],
  tournament_score_entries: [1, 2, 3].map((i) => ({ match_id: 98, user_id: P(i), score1: 6, score2: 4, level_change: null })),
  leagues: [{ id: 50, name: "Tuesday League", organiser_id: me.id, mode: "individual", starts_on: days(-10).slice(0, 10), weeks: 3, status: "active" }],
  league_entrants: lg.map((i, k) => ({ id: 51 + k, league_id: 50, user_id: P(i), name: short(i), removed_at: null })),
  league_fixtures: fixtures,
  match_results: [r1.match_results, r2.match_results],
  match_result_participants: [...r1.parts, ...r2.parts],
  match_result_sets: [...r1.sets, ...r2.sets],
  ladders: [{ id: 60, name: "Club Ladder", organiser_id: me.id, mode: "individual", accept_hours: 72, inactive_days: 21 }],
  ladder_rungs: [0, 1, 3, 5, 2, 7].map((i, k) => ({ id: 61 + k, ladder_id: 60, user_id: P(i), name: short(i), position: k + 1, last_active_at: days(-2) })),
  ladder_challenges: [{ id: 75, ladder_id: 60, challenger_id: 64, defender_id: 62, status: "pending", respond_by: days(2), challenger_won: null, score: null, created_at: days(-1) }],
});

{
  const { context, page } = await session(me);
  await fetch(`${FAKE}/storage/v1/object/event-logos/${LOGO_PATH}`, { method: "POST", headers: { "Content-Type": "image/png" }, body: await makeLogo(page) });

  // 1. Competitive nights and tournaments.
  await go(page, "/events/new");
  await page.getByPlaceholder("Required").fill("House of Padel");
  await page.getByRole("button", { name: "Competitive" }).click();
  await page.getByText("a quarter of a normal game").waitFor();
  await page.getByText("Type", { exact: true }).first().scrollIntoViewIfNeeded();
  await shot(page, "01-night-new-competitive");
  await go(page, "/events/700");
  await page.getByText("3 of 4 confirmed").waitFor();
  await shot(page, "02-night-court-to-confirm");
  await page.getByRole("button", { name: "Confirm 15–9" }).click();
  await page.getByText("Confirmed by all four").waitFor();
  await shot(page, "03-night-court-confirmed");
  await go(page, "/events/710");
  await page.getByText("Confirm Your Scores").waitFor();
  await shot(page, "04-night-finished-confirm-your-scores");
  await page.getByRole("button", { name: "Not Right?" }).first().click();
  await page.waitForTimeout(400);
  await shot(page, "05-night-dispute-entry");
  await go(page, "/tournaments/new");
  await page.getByRole("button", { name: "Competitive" }).click();
  await shot(page, "06-tournament-new-competitive", { full: true });
  await go(page, "/tournaments/95");
  await page.getByText("3 of 4 confirmed").waitFor();
  await page.getByRole("button", { name: "Confirm 6–4" }).scrollIntoViewIfNeeded();
  await shot(page, "07-tournament-final-to-confirm");

  // 2. Removing a player.
  await go(page, "/leagues/50");
  await page.getByText("2 of 6 played").waitFor();
  await page.getByRole("button", { name: "Remove a Player" }).click();
  await page.getByRole("radio", { name: /Darragh N/ }).click();
  await page.getByLabel("Reason for removing them").fill("Moved to Cork for work");
  await shot(page, "08-league-remove-sheet");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.locator(".ios-alert").waitFor();
  await shot(page, "09-league-remove-alert");
  await page.locator(".ios-alert").getByRole("button", { name: "Remove" }).click();
  await page.getByText("W/O").first().waitFor();
  await shot(page, "10-league-after-removal", { full: true });
  await go(page, "/ladders/60");
  await page.getByRole("button", { name: "Remove a Player" }).click();
  await page.getByRole("radio", { name: /Cian W/ }).click();
  await page.getByLabel("Reason for removing them").fill("Left the club");
  await shot(page, "11-ladder-remove-sheet");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.locator(".ios-alert").getByRole("button", { name: "Remove" }).click();
  await page.getByText("Cancelled: a player left the ladder").waitFor();
  await shot(page, "12-ladder-after-removal", { full: true });

  // 3. Company nights.
  await go(page, "/events/new");
  await page.getByPlaceholder("Required").fill("House of Padel");
  await page.getByRole("switch", { name: "Company Event" }).click();
  await page.getByLabel("Company name").fill("Brightwater Energy");
  await page.getByLabel("Choose a company logo").setInputFiles({ name: "brightwater.png", mimeType: "image/png", buffer: await makeLogo(page) });
  await page.getByText("brightwater.png").waitFor();
  await page.getByText("brightwater.png").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot(page, "13-night-new-company");
  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByLabel("Choose a company logo").setInputFiles({ name: "brochure.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await page.getByText("Choose the logo as a PNG, JPEG or WebP picture.").waitFor();
  await shot(page, "14-night-new-company-wrong-file");
  await go(page, "/events/725");
  await page.getByText("Brightwater Energy Team Social").waitFor();
  await shot(page, "15-company-night-page");
  await go(page, "/events/720");
  await page.locator(".ios-results-card").waitFor();
  await shot(page, "16-company-night-results");
  await shot(page, "16b-company-night-results-full", { full: true });
  const og = await fetch(`${APP}/events/720/opengraph-image`);
  writeFileSync(join(OUT, "17-company-night-share-picture.png"), Buffer.from(await og.arrayBuffer()));
  console.log("saved 17-company-night-share-picture.png");
  await context.close();
}
{
  // The player who was removed sees why.
  const { context, page } = await session(people[3]);
  await go(page, "/leagues/50");
  await page.getByText("You’re No Longer in This League").waitFor();
  await shot(page, "18-league-removed-player-view");
  await context.close();
}
{
  // Dark mode: the company night's results card.
  const { context, page } = await session(me, { colorScheme: "dark" });
  await go(page, "/events/720");
  await page.locator(".ios-results-card").waitFor();
  await shot(page, "19-company-night-results-dark");
  await go(page, "/events/725");
  await page.getByText("Brightwater Energy Team Social").waitFor();
  await shot(page, "20-company-night-page-dark");
  await context.close();
}
await browser.close();
stopAll();
process.exit(0);
