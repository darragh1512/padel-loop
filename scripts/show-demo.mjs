// Starts Padel Loop with the demo world (see DEMO.md), for showing it off.
//
//   npm run demo
//
// It runs two things on this computer and stops both on Ctrl+C:
//   1. the stand-in database (tests/e2e/fake-supabase.mjs), filled with the
//      demo world (tests/e2e/demo-seed.mjs): made-up players, real venues;
//   2. the app, in development mode, pointed at that stand-in.
//
// The live database is never contacted: the app is told the stand-in's
// address, which overrides .env.local. Nothing is saved: stop it and the demo
// world is gone; start it again and it's fresh, with this week's dates.
//
// A phone on the same Wi-Fi can open it too: the address is printed when it's
// ready. (On a work or café Wi-Fi that keeps devices apart, it won't reach.)

import { spawn, spawnSync } from "node:child_process";
import { networkInterfaces } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_LOGIN, loadDemo } from "../tests/e2e/demo-seed.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP_PORT = Number(process.env.DEMO_PORT ?? 3000);
const DB_PORT = 3199;

/** This computer's address on the Wi-Fi (home networks: 192.168.x.x, 10.x.x.x, 172.16-31.x.x). */
function wifiAddress() {
  const all = Object.values(networkInterfaces()).flat().filter((a) => a && a.family === "IPv4" && !a.internal);
  const home = all.find((a) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address));
  return (home ?? all[0])?.address ?? "127.0.0.1";
}
const ip = wifiAddress();
const dbUrl = `http://${ip}:${DB_PORT}`;
if (/supabase\.(co|in)/.test(dbUrl)) throw new Error("Refusing to start: that's a real database address.");

const children = [];
function stopAll() {
  for (const c of children) {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
    else c.kill("SIGTERM");
  }
}
process.on("exit", stopAll);
process.on("SIGINT", () => process.exit(0));

function start(cmd, args, env, ready, label) {
  return new Promise((res, rej) => {
    const child = spawn(cmd, args, { cwd: root, shell: process.platform === "win32", env: { ...process.env, ...env } });
    children.push(child);
    let log = "";
    let done = false;
    const onData = (d) => {
      log += d;
      if (!done && ready.test(log)) {
        done = true;
        res();
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => {
      if (!done) rej(new Error(`${label} stopped (${code}):\n${log.slice(-1500)}`));
      else if (code) console.error(`${label} stopped (${code}).`);
    });
  });
}

console.log("Starting the stand-in database…");
await start("node", [join(root, "tests/e2e/fake-supabase.mjs"), String(DB_PORT)], { FAKE_SUPABASE_HOST: "0.0.0.0" }, /listening/, "The stand-in database");
await loadDemo(`http://127.0.0.1:${DB_PORT}`);
console.log("Demo world loaded: 40 players, 24 Dublin venues, a week of games.");

console.log("Starting the app (the first page takes a few seconds to prepare)…");
await start(
  "npx",
  ["next", "dev", "-H", "0.0.0.0", "-p", String(APP_PORT)],
  {
    NEXT_PUBLIC_SUPABASE_URL: dbUrl,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-key-for-the-demo",
    NEXT_PUBLIC_POSTHOG_KEY: "",
    NEXT_PUBLIC_SENTRY_DSN: "",
    DEMO_LAN_HOST: ip,
    // The founders' dashboard shows made-up DEMO numbers (this computer only).
    NEXT_PUBLIC_FOUNDERS_DEMO: "1",
  },
  /Ready|Local:/,
  "The app",
);

console.log(`
  Padel Loop demo is running.

  On this computer:  http://localhost:${APP_PORT}
  On a phone:        http://${ip}:${APP_PORT}   (same Wi-Fi)

  Log in with:       ${DEMO_LOGIN.email}
  Password:          ${DEMO_LOGIN.password}

  Founders' dashboard (made-up DEMO numbers): http://localhost:${APP_PORT}/founders

  Walkthrough: DEMO.md. Press Ctrl+C here to stop.
`);
