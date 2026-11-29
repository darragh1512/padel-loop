// Draws the iPhone app's icon and launch screen from the master artwork
// (public/icons/padel-loop-icon.svg), using the Chrome already on this computer.
// Rerun after changing the artwork:  node native/make-icons.mjs

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const svg = readFileSync(join(root, "public/icons/padel-loop-icon.svg"), "utf8");
const assets = join(root, "ios/App/App/Assets.xcassets");

const browser = await chromium.launch({ channel: "chrome" });
async function draw(size, html, path) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0">${html}</body></html>`);
  // Apple refuses app icons with see-through parts, so the icon is flattened.
  await page.screenshot({ path, omitBackground: false });
  await page.close();
}

// App icon: 1024 × 1024, edge to edge. iPhone rounds the corners itself.
await draw(1024, `<div style="width:1024px;height:1024px;background:#1262a8">${svg.replace("<svg ", '<svg width="1024" height="1024" ')}</div>`, join(assets, "AppIcon.appiconset/AppIcon-512@2x.png"));

// Launch screen: the icon in the middle of the app's light background.
const splash = `<div style="width:2732px;height:2732px;background:#F2F2F7;display:flex;align-items:center;justify-content:center">
  <div style="width:560px;height:560px;border-radius:124px;overflow:hidden">${svg.replace("<svg ", '<svg width="560" height="560" ')}</div></div>`;
for (const name of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) {
  await draw(2732, splash, join(assets, "Splash.imageset", name));
}
await browser.close();
console.log("iPhone icon and launch screen drawn.");
