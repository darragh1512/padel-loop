// Quick pictures of chosen screens against servers already running (demo data).
//   node tests/e2e/shots-now.mjs <folder> <name=path> ...
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { DEMO_LOGIN, loadDemo } from "./demo-seed.mjs";
const [out, ...list] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const APP = "http://127.0.0.1:3210";
await loadDemo("http://127.0.0.1:3199");
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: Number(process.env.W ?? 393), height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: process.env.SCHEME ?? "light", locale: "en-IE", timezoneId: "Europe/Dublin" });
await ctx.route("**/*", (r) => (["127.0.0.1", "localhost"].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
if (!process.env.SIGNED_OUT) {
  await page.goto(`${APP}/login`);
  await page.getByPlaceholder("you@example.com").fill(DEMO_LOGIN.email);
  await page.getByPlaceholder("Your password").fill(DEMO_LOGIN.password);
  await page.getByRole("button", { name: "Log In" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  await page.waitForTimeout(1500);
}
for (const item of list) {
  const [name, path] = item.split("=");
  if (path === "@me") await page.locator(".ios-tabbar a", { hasText: "Profile" }).click();
  else await page.goto(APP + path);
  await page.waitForTimeout(1800);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 1) console.log(name, "is", wide, "px too wide");
  const full = !process.env.VIEW;
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: full });
  console.log(name);
}
await browser.close();
