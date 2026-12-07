// Phone-size screenshots for the 7 December (b) build: the Social look (the
// court wall), the Social | Competitive switch on Home and Discover, the
// stub tearing off a ticket, and the small fixes. Uses the stand-in database
// and the made-up demo world (demo-seed.mjs) only.
//
//   node tests/e2e/build.mjs
//   node tests/e2e/phone-shots-2026-12-07b.mjs [folder] [only]
//
// [only]: a word to shoot just the matching shots, e.g. "home".
//
// Whole-page pictures ("-full") are big, so they go to .screens-full/<folder
// name>/ in the project, which git ignores; only phone-sized ones are kept in git.

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, dirname, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { DEMO_LOGIN, loadDemo } from "./demo-seed.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const OUT = resolve(root, process.argv[2] ?? "docs/screenshots/2026-12-07b");
const ONLY = process.argv[3] ?? "";
const FULL_OUT = join(root, ".screens-full", basename(OUT));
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

await start("node", [join(here, "fake-supabase.mjs"), "3199"], /listening/);
await start("npx", ["next", "start", "-p", "3210", "-H", "127.0.0.1"], /Ready|Local:/);
mkdirSync(OUT, { recursive: true });
mkdirSync(FULL_OUT, { recursive: true });
await loadDemo(FAKE);

const browser = await chromium.launch({ channel: "chrome" });
const PHONE = { viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "en-IE", timezoneId: "Europe/Dublin" };

async function session(scheme = "light", extra = {}) {
  const context = await browser.newContext({ ...PHONE, colorScheme: scheme, ...extra });
  // Nothing leaves this computer.
  await context.route("**/*", (route) => (["127.0.0.1", "localhost"].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort()));
  const page = await context.newPage();
  await page.goto(`${APP}/login`);
  await page.getByPlaceholder("you@example.com").fill(DEMO_LOGIN.email);
  await page.getByPlaceholder("Your password").fill(DEMO_LOGIN.password);
  await page.getByRole("button", { name: "Log In" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  return { context, page };
}
async function shot(page, name, { full = false, wait = 1100 } = {}) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(wait);
  await page.screenshot({ path: join(full ? FULL_OUT : OUT, `${name}.png`), fullPage: full });
  console.log(`saved ${full ? ".screens-full/" : ""}${name}.png`);
}
const go = (page, path) => page.goto(`${APP}${path}`);
const want = (name) => !ONLY || name.includes(ONLY);

/** Puts this phone on a world, as if the player had last chosen it. */
async function pickWorld(page, world) {
  await page.getByTestId(`world-${world}`).click();
  await page.waitForTimeout(900);
}

for (const scheme of ["light", "dark"]) {
  const { context, page } = await session(scheme);
  if (want("home")) {
    await go(page, "/");
    await page.getByTestId("world-switch").waitFor();
    await pickWorld(page, "social");
    await go(page, "/");
    await page.getByTestId("ticket").first().waitFor();
    await shot(page, `01-home-social-${scheme}`);
    await shot(page, `01-home-social-${scheme}-full`, { full: true, wait: 200 });
    await pickWorld(page, "competitive");
    await shot(page, `02-home-competitive-${scheme}`);
    await shot(page, `02-home-competitive-${scheme}-full`, { full: true, wait: 200 });
    await pickWorld(page, "social");
  }
  if (want("discover")) {
    await go(page, "/discover");
    await page.getByTestId("world-switch").waitFor();
    // All levels and dates, so the whole week shows.
    await page.evaluate(() => localStorage.removeItem("pl-discover"));
    await pickWorld(page, "social");
    await page.getByTestId("ticket").first().waitFor();
    await shot(page, `03-discover-social-${scheme}`);
    await shot(page, `03-discover-social-${scheme}-full`, { full: true, wait: 200 });
    await pickWorld(page, "competitive");
    await shot(page, `04-discover-competitive-${scheme}`);
    await shot(page, `04-discover-competitive-${scheme}-full`, { full: true, wait: 200 });
    await pickWorld(page, "social");
  }
  if (want("game")) {
    await go(page, "/games/2002"); // friendly, tonight, last spot
    await page.getByTestId("ticket-strip").waitFor();
    await shot(page, `05-game-friendly-${scheme}`);
    await go(page, "/games/2003"); // competitive: floodlit, unchanged
    await shot(page, `06-game-competitive-${scheme}`);
    await go(page, "/games/2101"); // yesterday: waiting for my score, with the deadline
    await page.getByText("Confirm by").waitFor();
    await page.getByText("Confirm by").scrollIntoViewIfNeeded();
    await shot(page, `07-game-confirm-by-${scheme}`);
    await go(page, "/games/2103"); // four days ago: too late
    await page.getByTestId("confirm-closed").waitFor();
    await page.getByTestId("confirm-closed").scrollIntoViewIfNeeded();
    await shot(page, `08-game-too-late-${scheme}`);
  }
  if (want("night")) {
    await go(page, "/events/500"); // live, round 2
    await page.getByText("Court 1").first().waitFor();
    await shot(page, `09-night-live-${scheme}`);
    await shot(page, `09-night-live-${scheme}-full`, { full: true, wait: 200 });
    await go(page, "/events/503"); // finished: the poster
    await page.locator(".ios-results-card").waitFor();
    await shot(page, `10-night-results-${scheme}`);
    await go(page, "/events/501"); // competitive night: floodlit badge
    await page.getByTestId("floodlit-badge").waitFor();
    await shot(page, `11-night-competitive-badge-${scheme}`);
  }
  if (want("league")) {
    await go(page, "/leagues/300"); // competitive league
    await page.getByText("Tuesday Night League").first().waitFor();
    await shot(page, `12-league-competitive-${scheme}`);
    await go(page, "/ladders/400"); // friendly ladder: Social
    await page.getByText("Kimmage Club Ladder").first().waitFor();
    await shot(page, `13-ladder-friendly-${scheme}`);
    await go(page, "/leagues/new");
    await page.getByTestId("play-type-note").waitFor();
    await shot(page, `14-league-new-type-${scheme}`);
    await go(page, "/tournaments/700");
    await page.getByText("Winter Cup").first().waitFor();
    await shot(page, `15-tournament-bracket-${scheme}`);
  }
  await context.close();
}

// The stub tearing off into My tickets, as a strip of frames. The browser's
// animations are slowed to a tenth so each frame can be caught.
if (want("tear")) {
  const { context, page } = await session("light");
  await go(page, "/");
  await pickWorld(page, "social");
  await go(page, "/");
  const ticket = page.getByTestId("ticket").nth(1);
  await ticket.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -260)); // My tickets and the ticket both in view
  await page.waitForTimeout(800);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0.1 });
  const frames = [];
  const grab = async () => frames.push((await page.screenshot({ clip: { x: 0, y: 300, width: 402, height: 520 } })).toString("base64"));
  await grab();
  // Pressed directly: with animations slowed, a pointer tap can't wait for the
  // page to be still. (At normal speed the button is tapped normally: flows.mjs.)
  await ticket.getByRole("button", { name: /Join/ }).evaluate((b) => b.click());
  for (let i = 0; i < 7; i++) {
    await page.waitForTimeout(i === 0 ? 300 : 950);
    await grab();
  }
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 });
  await page.waitForTimeout(600);
  await grab();
  // Lay the frames side by side on one picture.
  const strip = await context.newPage();
  await strip.setViewportSize({ width: 402 * 3, height: 874 * 3 });
  await strip.setContent(`<body style="margin:0;background:#191407"><div id="s" style="display:inline-flex;gap:6px;padding:6px">${frames
    .map((f, i) => `<figure style="margin:0;color:#f3e9d2;font:12px monospace"><img src="data:image/png;base64,${f}" style="width:268px;display:block"><figcaption>${i === 0 ? "before" : i === frames.length - 1 ? "after" : `frame ${i}`}</figcaption></figure>`)
    .join("")}</div></body>`);
  await strip.waitForTimeout(300);
  await strip.locator("#s").screenshot({ path: join(OUT, "16-ticket-tear-strip.png") });
  console.log("saved 16-ticket-tear-strip.png");
  await context.close();
}

// The share pictures (what WhatsApp shows when a link is sent).
if (want("share")) {
  for (const [path, name] of [["/games/2002/opengraph-image", "17-share-friendly-game"], ["/events/503/opengraph-image", "18-share-night-results"], ["/events/502/opengraph-image", "19-share-company-night"], ["/games/2003/opengraph-image", "20-share-competitive-game"], ["/tournaments/700/opengraph-image", "21-share-tournament"]]) {
    const r = await fetch(`${APP}${path}`);
    const { writeFileSync } = await import("node:fs");
    writeFileSync(join(OUT, `${name}.png`), Buffer.from(await r.arrayBuffer()));
    console.log(`saved ${name}.png (${r.status})`);
  }
}

await browser.close();
stopAll();
process.exit(0);
