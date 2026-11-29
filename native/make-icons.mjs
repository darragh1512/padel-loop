// Draws the iPhone app's icon and launch screen from the master artwork
// (public/icons/padel-loop-icon.svg), using the Chrome already on this computer.
// Rerun after changing the artwork:  node native/make-icons.mjs

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const svg = readFileSync(join(root, "public/icons/padel-loop-icon.svg"), "utf8");
const assets = join(root, "ios/App/App/Assets.xcassets");

const browser = await chromium.launch({ channel: "chrome" });
async function draw(size, html, path, transparent = false) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;background:transparent">${html}</body></html>`);
  // Apple refuses app icons with see-through parts, so icons are flattened,
  // except Android's round icon, whose corners must be see-through.
  await page.screenshot({ path, omitBackground: transparent });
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
// ── Android ──────────────────────────────────────────────────────────────────
const res = join(root, "android/app/src/main/res");
if (existsSync(res)) {
  const BLUE = "#1262a8";
  const icon = (px) => svg.replace("<svg ", `<svg width="${px}" height="${px}" `);
  // Standard and round launcher icons, at each screen density.
  for (const [dpi, px] of [["mdpi", 48], ["hdpi", 72], ["xhdpi", 96], ["xxhdpi", 144], ["xxxhdpi", 192]]) {
    await draw(px, `<div style="width:${px}px;height:${px}px;background:${BLUE}">${icon(px)}</div>`, join(res, `mipmap-${dpi}/ic_launcher.png`));
    await draw(px, `<div style="width:${px}px;height:${px}px;border-radius:50%;overflow:hidden;background:${BLUE}">${icon(px)}</div>`, join(res, `mipmap-${dpi}/ic_launcher_round.png`), true);
  }
  // Adaptive icon foreground: phones crop it to circles, squircles and so on,
  // so the artwork is shrunk to sit inside the safe middle area.
  for (const [dpi, px] of [["mdpi", 108], ["hdpi", 162], ["xhdpi", 216], ["xxhdpi", 324], ["xxxhdpi", 432]]) {
    const inner = Math.round(px * 0.86);
    await draw(px, `<div style="width:${px}px;height:${px}px;background:${BLUE};display:flex;align-items:center;justify-content:center">${icon(inner)}</div>`, join(res, `mipmap-${dpi}/ic_launcher_foreground.png`));
  }
  writeFileSync(join(res, "values/ic_launcher_background.xml"), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BLUE}</color>\n</resources>\n`);
  // Launch screens: the icon in the middle of the app's light background.
  const splashSizes = [["drawable", 480, 320]];
  for (const [dpi, w, h] of [["mdpi", 320, 480], ["hdpi", 480, 800], ["xhdpi", 720, 1280], ["xxhdpi", 960, 1600], ["xxxhdpi", 1280, 1920]]) {
    splashSizes.push([`drawable-port-${dpi}`, w, h], [`drawable-land-${dpi}`, h, w]);
  }
  for (const [folder, w, h] of splashSizes) {
    const side = Math.round(Math.min(w, h) * 0.3);
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await page.setContent(`<html><body style="margin:0"><div style="width:${w}px;height:${h}px;background:#F2F2F7;display:flex;align-items:center;justify-content:center"><div style="width:${side}px;height:${side}px;border-radius:${Math.round(side * 0.22)}px;overflow:hidden">${icon(side)}</div></div></body></html>`);
    await page.screenshot({ path: join(res, folder, "splash.png") });
    await page.close();
  }
  console.log("Android icons and launch screens drawn.");
}

await browser.close();
console.log("iPhone icon and launch screen drawn.");
