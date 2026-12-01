// Draws the app's PNG icons from apps/web/public/icon.svg with Playwright's
// Chromium (T0.12). Run it after changing the SVG, and commit what it writes:
//
//   node scripts/make-icons.mjs
//
// - icon-192.png and icon-512.png: the icon as it is, rounded corners and all.
// - icon-maskable-512.png and apple-touch-icon.png (180 px): square to the
//   edges, since Android and iOS cut their own shape. The ring sits well inside
//   the maskable safe zone (a circle of 40% of the width around the centre).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const publicDir = fileURLToPath(new URL("../apps/web/public/", import.meta.url));
const svg = readFileSync(`${publicDir}icon.svg`, "utf8");
const square = svg.replace(/ rx="\d+"/, "");
if (square === svg) throw new Error("icon.svg has no rounded corners to square off");

const icons = [
  { file: "icon-192.png", size: 192, source: svg },
  { file: "icon-512.png", size: 512, source: svg },
  { file: "icon-maskable-512.png", size: 512, source: square },
  { file: "apple-touch-icon.png", size: 180, source: square },
];

const browser = await chromium.launch();
try {
  for (const { file, size, source } of icons) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    const sized = source.replace("<svg ", `<svg width="${size}" height="${size}" `);
    await page.setContent(`<style>html,body{margin:0;background:transparent}</style>${sized}`);
    await page.screenshot({ path: `${publicDir}${file}`, omitBackground: true });
    await page.close();
    console.log(`make-icons: wrote ${file}`);
  }
} finally {
  await browser.close();
}
