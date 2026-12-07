// Speed check: how long the main screens take on a mid-range phone with a
// weak signal. Each screen is opened three times with nothing cached, the
// phone's processor slowed four times and the connection set to "slow 4G"
// (1.6 Mbit/s down, 150 ms delay: what Google's mobile tests use). Reports the
// middle of the three for:
//   - first paint: when anything first appears;
//   - main content: when the biggest thing on screen has appeared (LCP);
//   - downloaded: everything the screen fetched, in KB.
// Stand-in database and demo world only.
//
//   node tests/e2e/build.mjs
//   node tests/e2e/speed-check.mjs <out.json>

import { spawn, spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { DEMO_LOGIN, loadDemo } from "./demo-seed.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const OUT = resolve(process.argv[2] ?? join(root, ".screens-full", "speed.json"));
const FAKE = "http://127.0.0.1:3199";
const APP = "http://127.0.0.1:3210";

const SCREENS = [
  ["Landing page", "/landing", false],
  ["Log in", "/login", false],
  ["Team packages", "/teams", false],
  ["Home", "/", true],
  ["Discover", "/discover", true],
  ["A game", "/games/2002", true],
  ["A social night", "/events/500", true],
  ["A tournament", "/tournaments/700", true],
  ["Profile", "/profile", true],
];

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

await start("node", [join(here, "fake-supabase.mjs"), "3199"], /listening/);
await start("npx", ["next", "start", "-p", "3210", "-H", "127.0.0.1"], /Ready|Local:/);
await loadDemo(FAKE);
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "en-IE", timezoneId: "Europe/Dublin" });
await context.route("**/*", (r) => (["127.0.0.1", "localhost"].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
await context.addInitScript(() => {
  window.__lcp = 0;
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) window.__lcp = e.startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });
});
const page = await context.newPage();
// Warm up once (the server's first answer for each screen is slower and isn't
// what a player sees), and sign in.
await page.goto(`${APP}/login`);
await page.getByPlaceholder("you@example.com").fill(DEMO_LOGIN.email);
await page.getByPlaceholder("Your password").fill(DEMO_LOGIN.password);
await page.getByRole("button", { name: "Log In" }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"));
for (const [, path] of SCREENS) await page.goto(`${APP}${path}`).catch(() => {});

const cdp = await context.newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const results = [];
for (const [name, path] of SCREENS) {
  const runs = [];
  for (let i = 0; i < 3; i++) {
    await page.goto("about:blank");
    let bytes = 0;
    const onFinish = (e) => (bytes += e.encodedDataLength || 0);
    cdp.on("Network.loadingFinished", onFinish);
    await page.goto(`${APP}${path}`, { waitUntil: "load", timeout: 60000 });
    await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(500);
    cdp.off("Network.loadingFinished", onFinish);
    const m = await page.evaluate(() => ({
      fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0,
      lcp: window.__lcp || 0,
    }));
    runs.push({ ...m, kb: bytes / 1024 });
  }
  const r = { name, path, firstPaint: Math.round(median(runs.map((x) => x.fcp))), mainContent: Math.round(median(runs.map((x) => x.lcp))), kb: Math.round(median(runs.map((x) => x.kb))) };
  results.push(r);
  console.log(`${name.padEnd(16)} first paint ${(r.firstPaint / 1000).toFixed(1)} s   main content ${(r.mainContent / 1000).toFixed(1)} s   ${r.kb} KB`);
}
writeFileSync(OUT, JSON.stringify(results, null, 2));
await browser.close();
stopAll();
process.exit(0);
