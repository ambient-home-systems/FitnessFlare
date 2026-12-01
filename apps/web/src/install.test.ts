// @vitest-environment node
/// <reference types="node" />
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { strings } from "./strings";

// What makes the app installable to an iPhone's home screen (T0.12): the
// manifest, the icons, and the page's head. Read from disk, in Node.
const web = new URL("../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, web), "utf8");
const manifest = JSON.parse(read("public/manifest.webmanifest")) as {
  name: string;
  short_name: string;
  start_url: string;
  display: string;
  background_color: string;
  theme_color: string;
  icons: { src: string; sizes: string; purpose: string }[];
};
const html = read("index.html");
const tokens = read("src/styles/tokens.css");

/** A colour token's value in one theme's block of tokens.css. */
function token(selector: string, name: string): string | undefined {
  const start = tokens.indexOf(`${selector} {`);
  const block = tokens.slice(start, tokens.indexOf("}", start));
  return new RegExp(`--ff-${name}:\\s*(#[0-9a-f]{6})`).exec(block)?.[1];
}

describe("installing the app", () => {
  it("is named as the app names itself, opens on Today, and stands alone", () => {
    expect(manifest.name).toBe(strings.app.name);
    expect(manifest.short_name).toBe(strings.app.shortName);
    expect(manifest.start_url).toBe("/today");
    expect(manifest.display).toBe("standalone");
    expect(html).toContain(
      `<meta name="apple-mobile-web-app-title" content="${strings.app.shortName}" />`,
    );
  });

  it("has every icon it names, with a maskable one and one for the iPhone's home screen", () => {
    for (const icon of manifest.icons) {
      expect(existsSync(new URL(`public${icon.src}`, web)), icon.src).toBe(true);
    }
    expect(manifest.icons.some((icon) => icon.purpose === "maskable")).toBe(true);
    expect(html).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />');
    expect(existsSync(new URL("public/apple-touch-icon.png", web))).toBe(true);
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
  });

  it("colours the bars around the app with each theme's ground", () => {
    const lightGround = token(":root", "ground");
    const darkGround = token(':root[data-theme="dark"]', "ground");
    expect(manifest.background_color).toBe(lightGround);
    expect(manifest.theme_color).toBe(lightGround);
    expect(html).toContain(
      `<meta name="theme-color" content="${lightGround}" media="(prefers-color-scheme: light)" />`,
    );
    expect(html).toContain(
      `<meta name="theme-color" content="${darkGround}" media="(prefers-color-scheme: dark)" />`,
    );
  });

  it("keeps the word Cloudflare out of the name and the icon", () => {
    expect(`${manifest.name} ${manifest.short_name}`).not.toMatch(/cloudflare/i);
    expect(read("public/icon.svg")).not.toMatch(/cloudflare/i);
  });
});
