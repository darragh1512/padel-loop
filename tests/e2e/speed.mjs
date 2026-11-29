// Speed check: loads the main screens over a slow phone connection and reports
// how long each takes and how much it downloads.
//
//   node tests/e2e/build.mjs        (once: a build pointing at the stand-in)
//   node tests/e2e/speed.mjs        prints a table; saves tests/e2e/output/speed.json
//
// "Slow" means a weak 4G signal: 150 ms delay per request, 1.6 Mbit/s down,
// 750 kbit/s up, and the processor slowed 4× to act like a mid-range phone.
// Like the screen tests, only the stand-in database on this computer is used.

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { person, game, players, PASSWORD } from "./flows.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.APP_ROOT ?? join(here, "..", "..");
const FAKE = "http://127.0.0.1:3199";
const APP = "http://127.0.0.1:3210";
const OUT = join(here, "output");
mkdirSync(OUT, { recursive: true });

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
const stopAll = () => children.forEach((c) => spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" }));
process.on("exit", stopAll);
const post = (path, body) => fetch(`${FAKE}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

await start("node", [join(here, "fake-supabase.mjs"), "3199"], /listening/);
await start("npx", ["next", "start", "-p", "3210", "-H", "127.0.0.1"], /Ready|Local:/);

// A believable amount of data: 40 games, a busy chat, a few results.
const me = person("Speedy"), others = Array.from({ length: 7 }, (_, i) => person(`Player${i}`));
const DAY = 24 * 60 * 60 * 1000;
const games = Array.from({ length: 40 }, (_, i) => game(900 + i, others[i % 7], { venue: `Club ${i % 9}`, game_time: new Date(Date.now() + (i + 2) * 3 * 60 * 60 * 1000).toISOString() }));
const roster = games.flatMap((g, i) => players(g.id, others[i % 7], others[(i + 1) % 7]));
roster.push(...players(900, me));
const messages = Array.from({ length: 60 }, (_, i) => ({ game_id: 900, user_id: (i % 2 ? me : others[0]).id, body: `Message number ${i + 1} about the game`, created_at: new Date(Date.now() - (60 - i) * 6 * 60 * 1000).toISOString() }));
await post("/__reset", {});
await post("/__seed", {
  users: [me, ...others].map((p) => p.user),
  profiles: [me, ...others].map((p) => p.profile),
  games: [...games, game(990, me, { game_time: new Date(Date.now() - 3 * DAY).toISOString() })],
  game_players: [...roster, ...players(990, me, ...others.slice(0, 3))],
  messages,
});

const PAGES = [
  { name: "Landing (signed out)", path: "/landing", ready: "Find a padel game", signedIn: false },
  { name: "Log in", path: "/login", ready: "Log In", signedIn: false },
  { name: "Shared game link (signed out)", path: "/games/901", ready: "Club 1", signedIn: false },
  { name: "Home", path: "/", ready: "Your Next Game", signedIn: true },
  { name: "Discover", path: "/discover", ready: "Club 3", signedIn: true },
  { name: "Game page", path: "/games/900", ready: "Players", signedIn: true },
  { name: "Game chat (60 messages)", path: "/games/900/chat", ready: "Message number 60", signedIn: true },
  { name: "Chats", path: "/chat", ready: "Club 0", signedIn: true },
  { name: "Profile", path: `/players/${me.id}`, ready: "Speedy", signedIn: true },
];

const browser = await chromium.launch({ channel: "chrome" });
const results = [];
for (const signedIn of [false, true]) {
  // serviceWorkers "block": every screen is measured as a true first visit,
  // without the offline cache the app normally builds up.
  const context = await browser.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "en-IE", timezoneId: "Europe/Dublin", serviceWorkers: "block" });
  await context.route("**/*", (r) => (["127.0.0.1", "localhost"].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
  const page = await context.newPage();
  if (signedIn) {
    await page.goto(`${APP}/login`);
    await page.getByPlaceholder("you@example.com").fill(me.email);
    await page.getByPlaceholder("Your password").fill(PASSWORD);
    await page.getByRole("button", { name: "Log In" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  }
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true }); // a first visit

  for (const p of PAGES.filter((x) => x.signedIn === signedIn)) {
    const bytes = { js: 0, image: 0, other: 0 };
    const types = new Map();
    const onResponse = (e) => types.set(e.requestId, e.type);
    const onDone = (e) => {
      const t = types.get(e.requestId);
      const key = t === "Script" ? "js" : t === "Image" ? "image" : "other";
      bytes[key] += e.encodedDataLength;
    };
    cdp.on("Network.responseReceived", onResponse);
    cdp.on("Network.loadingFinished", onDone);
    const t0 = Date.now();
    await page.goto(`${APP}${p.path}`, { waitUntil: "commit" });
    await page.getByText(p.ready, { exact: false }).first().waitFor({ timeout: 60000 });
    const ready = Date.now() - t0;
    await page.waitForLoadState("networkidle").catch(() => {});
    const settled = Date.now() - t0;
    cdp.off("Network.responseReceived", onResponse);
    cdp.off("Network.loadingFinished", onDone);
    const kb = (n) => Math.round(n / 1024);
    results.push({ page: p.name, readySeconds: +(ready / 1000).toFixed(1), settledSeconds: +(settled / 1000).toFixed(1), jsKB: kb(bytes.js), imageKB: kb(bytes.image), otherKB: kb(bytes.other) });
    console.log(`${p.name.padEnd(32)} usable ${(ready / 1000).toFixed(1).padStart(5)}s   done ${(settled / 1000).toFixed(1).padStart(5)}s   JS ${String(kb(bytes.js)).padStart(4)} KB   images ${String(kb(bytes.image)).padStart(4)} KB   other ${String(kb(bytes.other)).padStart(4)} KB`);
  }
  await context.close();
}
await browser.close();
writeFileSync(join(OUT, "speed.json"), JSON.stringify(results, null, 2));
stopAll();
process.exit(0);
