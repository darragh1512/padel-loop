// A brand-new player's first look: no games, no friends, no history. Takes
// phone-size pictures of every screen they can reach, in two worlds:
//   "empty": nobody has posted anything yet (the first week after launch);
//   "busy":  the demo world, but this player hasn't joined anything.
// Stand-in database only.
//
//   node tests/e2e/build.mjs
//   node tests/e2e/first-time-shots.mjs <folder> [only]

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { demoSeed } from "./demo-seed.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const OUT = resolve(process.argv[2] ?? join(root, ".screens-full", "first-time"));
const ONLY = process.argv[3] ?? "";
const FAKE = "http://127.0.0.1:3199";
const APP = "http://127.0.0.1:3210";
const PASSWORD = "first-time-2026";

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
const stopAll = () => children.forEach((c) => spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" }));
process.on("exit", stopAll);
const post = (path, body) => fetch(`${FAKE}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const NEW = { id: "f1000000-0000-4000-8000-000000000001", email: "new.player@example.test", name: "Orla New" };
const newProfile = { id: NEW.id, name: NEW.name, level: 3.0, level_matches: 0, level_source: "questions", skill_level: "Intermediate", rating: 1000, home_area: "Ranelagh", onboarded_at: new Date().toISOString() };

async function loadWorld(kind) {
  await post("/__reset", {});
  const user = { id: NEW.id, email: NEW.email, password: PASSWORD };
  if (kind === "empty") {
    const venues = demoSeed().venues;
    const r = await post("/__seed", { users: [user], profiles: [newProfile], venues });
    if (!r.ok) throw new Error(`seed failed ${r.status}`);
  } else {
    const d = demoSeed();
    const r = await post("/__seed", { ...d, users: [...d.users, user], profiles: [...d.profiles, newProfile] });
    if (!r.ok) throw new Error(`seed failed ${r.status}`);
  }
}

const SCREENS = [
  ["home-social", "/", "social"],
  ["home-competitive", "/", "competitive"],
  ["discover-social", "/discover", "social"],
  ["discover-competitive", "/discover", "competitive"],
  ["my-games", "/my-games"],
  ["chats", "/chat"],
  ["connections", "/connections"],
  ["notifications", "/notifications"],
  ["profile", "/profile"],
  ["nights", "/events"],
  ["leagues", "/leagues"],
  ["leaderboard", "/leaderboard"],
  ["search", "/search"],
];

await start("node", [join(here, "fake-supabase.mjs"), "3199"], /listening/);
await start("npx", ["next", "start", "-p", "3210", "-H", "127.0.0.1"], /Ready|Local:/);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
for (const kind of ["empty", "busy"]) {
  await loadWorld(kind);
  for (const scheme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: scheme, locale: "en-IE", timezoneId: "Europe/Dublin" });
    await context.route("**/*", (r) => (["127.0.0.1", "localhost"].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
    const page = await context.newPage();
    await page.goto(`${APP}/login`);
    await page.getByPlaceholder("you@example.com").fill(NEW.email);
    await page.getByPlaceholder("Your password").fill(PASSWORD);
    await page.getByRole("button", { name: "Log In" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"));
    for (const [name, path, world] of SCREENS) {
      if (ONLY && !name.includes(ONLY)) continue;
      await page.goto(`${APP}${path}`);
      if (world) await page.getByTestId(`world-${world}`).click({ timeout: 5000 }).catch(() => {});
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(1200);
      await page.screenshot({ path: join(OUT, `${kind}-${name}-${scheme}.png`) });
      await page.screenshot({ path: join(OUT, `${kind}-${name}-${scheme}-full.png`), fullPage: true });
    }
    await context.close();
  }
}
console.log(`saved pictures in ${OUT}`);
await browser.close();
stopAll();
process.exit(0);
