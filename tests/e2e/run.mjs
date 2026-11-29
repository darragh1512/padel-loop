// The screen tests: open Padel Loop in Chrome on this computer and click
// through the main things a player does, checking each one works.
//
// How it stays safe: the app under test is a build that points at the stand-in
// database (fake-supabase.mjs), and Chrome is told to refuse every request that
// isn't to this computer. Nothing reaches the live database, analytics or
// error tracking.
//
// Use:
//   npm run test:screens            build for testing, then run every test
//   node tests/e2e/run.mjs          run against an existing test build
//   ONLY=signup,chat node tests/e2e/run.mjs   run some tests
//   SHOTS=1 ...                     also save a screenshot after every test
//
// Results print as PASS / FAIL lines; screenshots of failures go to
// tests/e2e/output/.

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { TESTS } from "./flows.mjs";

const here = dirname(fileURLToPath(import.meta.url));
// APP_ROOT lets these tests run against another copy of the app (another branch).
const root = process.env.APP_ROOT ?? join(here, "..", "..");
const OUT = join(here, "output");
mkdirSync(OUT, { recursive: true });

export const FAKE = "http://127.0.0.1:3199";
export const APP = "http://127.0.0.1:3210";

const children = [];
function start(cmd, args, ready, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, env: { ...process.env, ...env }, shell: process.platform === "win32" });
    children.push(child);
    let log = "";
    const onData = (d) => {
      log += d;
      if (ready.test(log)) resolve(child);
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => reject(new Error(`${cmd} ${args.join(" ")} exited (${code}):\n${log.slice(-2000)}`)));
    setTimeout(() => reject(new Error(`${cmd} didn't start in time:\n${log.slice(-2000)}`)), 120000);
  });
}
let stopped = false;
function stopAll() {
  if (stopped) return;
  stopped = true;
  for (const c of children) {
    try {
      if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
      else c.kill();
    } catch {}
  }
}
process.on("exit", stopAll);
process.on("SIGINT", () => process.exit(130));

await start("node", [join(here, "fake-supabase.mjs"), "3199"], /listening/);
await start("npx", ["next", "start", "-p", "3210", "-H", "127.0.0.1"], /Ready|started server|Local:/);

const browser = await chromium.launch({ channel: "chrome", headless: process.env.HEADED !== "1" });
const only = process.env.ONLY ? new Set(process.env.ONLY.split(",")) : null;
const results = [];

for (const t of TESTS) {
  if (only && !only.has(t.name)) continue;
  // Tests marked "[branch N]" check a feature that only exists on that branch.
  // BRANCH=N runs the shared tests plus that branch's own; unset runs everything.
  const tag = /^\[branch (\d+)\]/.exec(t.about)?.[1];
  if (process.env.BRANCH && tag && tag !== process.env.BRANCH) continue;
  await fetch(`${FAKE}/__reset`, { method: "POST" });
  const context = await browser.newContext({
    viewport: t.viewport ?? { width: 402, height: 874 },
    deviceScaleFactor: t.scale ?? 2,
    isMobile: true,
    hasTouch: true,
    locale: "en-IE",
    timezoneId: "Europe/Dublin",
    colorScheme: t.colorScheme ?? "light",
  });
  // The safety net: only this computer may be contacted.
  await context.route("**/*", (route) => {
    const host = new URL(route.request().url()).hostname;
    if (host === "127.0.0.1" || host === "localhost") return route.continue();
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const started = Date.now();
  try {
    await t.run({ page, context, fake: fakeApi, app: APP, out: OUT });
    results.push({ name: t.name, ok: true, ms: Date.now() - started });
    console.log(`PASS  ${t.name}  (${((Date.now() - started) / 1000).toFixed(1)}s)  ${t.about}`);
    if (process.env.SHOTS === "1") await page.screenshot({ path: join(OUT, `${t.name}.png`) });
  } catch (e) {
    results.push({ name: t.name, ok: false, error: String(e?.message ?? e) });
    console.log(`FAIL  ${t.name}  ${t.about}\n      ${String(e?.message ?? e).split("\n").slice(0, 6).join("\n      ")}`);
    if (errors.length) console.log(`      page errors: ${errors.slice(0, 3).join(" | ")}`);
    await page.screenshot({ path: join(OUT, `FAIL-${t.name}.png`) }).catch(() => {});
  }
  await context.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(join(OUT, "results.json"), JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length} of ${results.length} passed${failed.length ? `; failed: ${failed.map((f) => f.name).join(", ")}` : ""}`);
stopAll();
process.exit(failed.length ? 1 : 0);

// ── talking to the stand-in database directly, to set up and check data ──────
async function fakeApi(path, body, token) {
  const res = await fetch(`${FAKE}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${path}: ${res.status} ${text}`);
  return data;
}
