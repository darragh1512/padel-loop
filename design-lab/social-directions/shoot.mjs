// Phone-size pictures of the Social directions, and one side-by-side sheet.
//   node design-lab/social-directions/shoot.mjs [out-folder] [a,b,c]
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] ?? join(here, "shots"));
const only = (process.argv[3] ?? "a,b,c").split(",");
mkdirSync(out, { recursive: true });
const FILES = { a: "a-corkboard.html", b: "b-courtwall.html", c: "c-ticketroll.html" };

const browser = await chromium.launch({ channel: "chrome" });
for (const scheme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, colorScheme: scheme });
  const page = await ctx.newPage();
  for (const k of only) {
    await page.goto(pathToFileURL(join(here, FILES[k])).href);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    await page.locator(".phone").screenshot({ path: join(out, `${k}-${scheme}.png`) });
    const tk = page.locator(".tk").first();
    if (await tk.count()) await tk.screenshot({ path: join(out, `${k}-ticket-${scheme}.png`), scale: "device" });
  }
  await ctx.close();
}
await browser.close();
console.log("written to", out);

// The comparison sheet: three phones side by side, two lines under each.
const CAPTIONS = {
  a: ["A · The Corkboard", "Cork board, pushpins, lima admission tickets with a papel stub on the right.", "Most playful and most 'pinned up'; the stamp lands on the stub."],
  b: ["B · The Court Wall", "The peña's blue painted wall; gig tickets taped up, naranja stub with the number sideways.", "Closest to the reference; biggest court, fewer games per screen."],
  c: ["C · The Ticket Roll", "Riso-orange wall; the games hang as one roll of raffle tickets from a bulldog clip.", "Straightest and easiest to scan; the stamps do the playing."],
};
const { readFileSync } = await import("node:fs");
const b2 = await chromium.launch({ channel: "chrome" });
for (const scheme of ["light", "dark"]) {
  for (const kind of ["", "ticket-"]) {
    const ctx = await b2.newContext({ viewport: { width: 1340, height: kind ? 520 : 1060 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const cells = only.map((k) => {
      const img = readFileSync(join(out, `${k}-${kind}${scheme}.png`)).toString("base64");
      const [t, l1, l2] = CAPTIONS[k];
      return `<figure><img src="data:image/png;base64,${img}"><figcaption><b>${t}</b><span>${l1}</span><span>${l2}</span></figcaption></figure>`;
    }).join("");
    await page.setContent(`<style>body{margin:0;background:#2b2b2b;font:15px/1.4 system-ui;color:#eee;display:flex;gap:28px;padding:28px;align-items:flex-start}
      figure{margin:0;width:402px}img{width:402px;display:block;border-radius:${kind ? 0 : 28}px}${kind ? "img{width:auto;max-width:402px;margin:20px auto}" : ""}
      figcaption{margin-top:14px;display:flex;flex-direction:column;gap:3px}b{font-size:17px}span{color:#ccc}</style>${cells}`);
    await page.screenshot({ path: join(out, `compare-${kind}${scheme}.png`), fullPage: true });
    await ctx.close();
  }
}
await b2.close();
console.log("comparison sheets written");
