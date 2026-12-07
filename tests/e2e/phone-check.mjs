// Phone check: opens every main screen at three phone sizes (iPhone SE,
// iPhone 15, a mid-range Android), in light and dark, against the stand-in
// database with the demo world, and reports:
//   - anything wider than the screen (it would scroll sideways or be cut off);
//   - text cut off by its box without an ellipsis;
//   - anything you can tap that's under 44 × 44 points (Apple's minimum).
// Overlaps are judged by eye from the pictures it saves.
//
//   node tests/e2e/build.mjs
//   node tests/e2e/phone-check.mjs <folder for pictures> [only]
//
// Writes report.json and one picture per screen and phone into the folder.

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { DEMO_LOGIN, loadDemo } from "./demo-seed.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const OUT = resolve(process.argv[2] ?? join(root, ".screens-full", "phone-check"));
const ONLY = process.argv[3] ?? "";
const FAKE = "http://127.0.0.1:3199";
const APP = "http://127.0.0.1:3210";

export const PHONES = {
  "iphone-se": { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2 },
  "iphone-15": { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3 },
  android: { viewport: { width: 360, height: 800 }, deviceScaleFactor: 2 },
};

// [name, path, what to wait for, signed in?]
const SCREENS = [
  ["home-social", "/", "[data-testid=ticket]", true, "social"],
  ["home-competitive", "/", "text=Competitive Games", true, "competitive"],
  ["discover-social", "/discover", "[data-testid=ticket]", true, "social"],
  ["discover-competitive", "/discover", "text=Tournaments", true, "competitive"],
  ["game-friendly", "/games/2002", "[data-testid=ticket-strip]", true],
  ["game-competitive", "/games/2003", "text=Players", true],
  ["game-confirm", "/games/2101", "text=Match Result", true],
  ["game-chat", "/games/2002/chat", "textarea, input", true],
  ["game-edit", "/games/2014/edit", "form, input", true],
  ["night-live", "/events/500", "text=Court 1", true],
  ["night-results", "/events/503", ".ios-results-card", true],
  ["night-competitive", "/events/501", "[data-testid=floodlit-badge]", true],
  ["nights", "/events", "main", true],
  ["night-new", "/events/new", "main input", true],
  ["league", "/leagues/300", "text=Tuesday Night League", true],
  ["leagues", "/leagues", "main", true],
  ["league-new", "/leagues/new", "[data-testid=play-type-note]", true],
  ["ladder", "/ladders/400", "text=Kimmage Club Ladder", true],
  ["tournament", "/tournaments/700", "text=Winter Cup", true],
  ["tournament-new", "/tournaments/new", "main input", true],
  ["my-games", "/my-games", "main", true],
  ["chats", "/chat", "main", true],
  ["group-chat", "/groups/800/chat", "main", true],
  ["create", "/create", "main input", true],
  ["profile", "/profile", "main", true],
  ["player", "/players/d0000000-0000-4000-8000-000000000002", "main", true],
  ["connections", "/connections", "main", true],
  ["notifications", "/notifications", "main", true],
  ["leaderboard", "/leaderboard", "main", true],
  ["search", "/search", "main", true],
  ["venue", "/venues/house-of-padel", "main", true],
  ["teams", "/teams", "main", false],
  ["landing", "/landing", "main", false],
  ["login", "/login", "input", false],
  ["signup", "/signup", "input", false],
  ["forgot", "/forgot-password", "input", false],
  ["terms", "/terms", "main", false],
  ["support", "/support", "main", false],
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

/** Runs in the page: what's too wide, cut off, or too small to tap. */
function inspect() {
  const W = window.innerWidth;
  const label = (el) => {
    const t = (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40);
    const cls = typeof el.className === "string" ? el.className.split(" ").filter(Boolean).slice(0, 2).join(".") : "";
    return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}${el.dataset.testid ? `[${el.dataset.testid}]` : ""} "${t}"`;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05 && !el.closest("[aria-hidden=true], [inert]");
  };
  // Inside something that scrolls sideways on purpose (chip rows), or a
  // decoration that runs off the edge by design (the tape, the wall).
  const insideScroller = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) return true;
      if (/(hidden|clip)/.test(s.overflowX) && p.getBoundingClientRect().right <= W + 1) return true;
    }
    return false;
  };
  const hits = (x, y, target, el) => {
    if (x < 0 || y < 0 || x >= W || y >= window.innerHeight) return false;
    const under = document.elementFromPoint(x, y);
    if (!under) return false;
    if (target.contains(under) || el.contains(under)) return true;
    // A label passes its taps to its own control.
    const lab = under.closest("label");
    return !!lab && (lab.control === el || lab.contains(el));
  };
  const tappableSpan = (target, el) => {
    target.scrollIntoView({ block: "center", inline: "nearest" });
    const r = target.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    if (!hits(cx, cy, target, el)) return { w: r.width, h: r.height }; // covered at its centre: judge by its box
    const reach = (dx, dy) => {
      let n = 0;
      while (n < 40 && hits(cx + dx * (n + 1), cy + dy * (n + 1), target, el)) n++;
      return n;
    };
    return { w: reach(-1, 0) + reach(1, 0) + 1, h: reach(0, -1) + reach(0, 1) + 1 };
  };
  const wide = [];
  const cut = [];
  const small = [];
  const pageWide = document.documentElement.scrollWidth > W + 1;
  for (const el of document.querySelectorAll("main *, nav *, header *, [role=dialog] *")) {
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    if ((r.right > W + 1 || r.left < -1) && !insideScroller(el) && r.width < W * 1.5) wide.push(`${label(el)} spans ${Math.round(r.left)}..${Math.round(r.right)}`);
    const s = getComputedStyle(el);
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (ownText && /(hidden|clip)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 2 && s.textOverflow !== "ellipsis") cut.push(label(el));
  }
  const tappable = "a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], summary";
  for (const el of document.querySelectorAll(tappable)) {
    if (!visible(el) || el.disabled) continue;
    // A link inside a sentence is exempt (it can't be bigger than the text).
    if (el.tagName === "A" && el.parentElement && /^(P|LI|SPAN)$/.test(el.parentElement.tagName) && el.parentElement.textContent.trim().length > el.textContent.trim().length + 10) continue;
    // A radio or checkbox drawn inside a bigger tappable label counts as the label.
    const target = (el.matches("input[type=radio], input[type=checkbox]") && el.closest("label")) || el;
    const r = target.getBoundingClientRect();
    if (r.width >= 43.5 && r.height >= 43.5) continue;
    // What counts is where a finger lands, not what's drawn: many buttons
    // carry an invisible extension (an ::after layer) or sit in a row that
    // passes taps to them. Measure the real tappable span through the
    // middle, by asking the page what's under each point.
    const { w, h } = tappableSpan(target, el);
    if (w < 43.5 || h < 43.5) small.push(`${label(el)} ${Math.round(w)}×${Math.round(h)}`);
  }
  return { pageWide, wide: [...new Set(wide)], cut: [...new Set(cut)], small: [...new Set(small)] };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  mkdirSync(OUT, { recursive: true });
  await start("node", [join(here, "fake-supabase.mjs"), "3199"], /listening/);
  await start("npx", ["next", "start", "-p", "3210", "-H", "127.0.0.1"], /Ready|Local:/);
  await loadDemo(FAKE);
  const browser = await chromium.launch({ channel: "chrome" });
  const report = {};
  // PHONES_ONLY=iphone-se and SCHEMES=light narrow a run.
  const phones = Object.entries(PHONES).filter(([n]) => !process.env.PHONES_ONLY || process.env.PHONES_ONLY.split(",").includes(n));
  const schemes = (process.env.SCHEMES ?? "light,dark").split(",");
  for (const [phone, size] of phones) {
    for (const scheme of schemes) {
      const context = await browser.newContext({ ...size, isMobile: true, hasTouch: true, colorScheme: scheme, locale: "en-IE", timezoneId: "Europe/Dublin" });
      await context.route("**/*", (r) => (["127.0.0.1", "localhost"].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
      const page = await context.newPage();
      let signedIn = false;
      for (const [name, path, waitFor, needsLogin, world] of SCREENS) {
        if (ONLY && !name.includes(ONLY)) continue;
        if (needsLogin && !signedIn) {
          await page.goto(`${APP}/login`);
          await page.getByPlaceholder("you@example.com").fill(DEMO_LOGIN.email);
          await page.getByPlaceholder("Your password").fill(DEMO_LOGIN.password);
          await page.getByRole("button", { name: "Log In" }).click();
          await page.waitForURL((u) => !u.pathname.startsWith("/login"));
          signedIn = true;
        }
        if (!needsLogin && signedIn) {
          await context.clearCookies();
          await page.goto(`${APP}/login`);
          await page.evaluate(() => localStorage.clear());
          signedIn = false;
        }
        await page.goto(`${APP}${path}`);
        if (world) {
          await page.getByTestId(`world-${world}`).click().catch(() => {});
        }
        await page.locator(waitFor).first().waitFor({ timeout: 10000 }).catch(() => {});
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(900);
        await page.screenshot({ path: join(OUT, `${name}-${phone}-${scheme}.png`) });
        const found = await page.evaluate(inspect);
        const key = `${name} @ ${phone} ${scheme}`;
        if (found.pageWide || found.wide.length || found.cut.length || found.small.length) report[key] = found;
      }
      await context.close();
    }
  }
  writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2));
  console.log(`checked; ${Object.keys(report).length} screen/phone combinations with findings; report.json in ${OUT}`);
  await browser.close();
  stopAll();
  process.exit(0);
}
