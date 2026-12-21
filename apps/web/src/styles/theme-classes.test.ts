// @vitest-environment node
/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Components use the tokens through Tailwind classes and nothing else (T0.10,
// implementation plan §10). Ported from Recipeflare. app.css clears Tailwind's
// default palette, so a colour class that is not in the theme produces no CSS
// at all and fails silently: this test catches that, and a hex colour or a
// `dark:` variant in a component.

const srcDir = new URL("..", import.meta.url).pathname;
const css = readFileSync(join(srcDir, "styles", "app.css"), "utf8");

/** Colour names the Tailwind theme defines, such as `ink` and `accent-tint`. */
const themeColours = new Set(
  [...css.matchAll(/--color-([a-z0-9-]+):/g)].map((match) => match[1] as string),
);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(path);
    }
    return /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name) ? [path] : [];
  });
}

const files = sourceFiles(srcDir).map((path) => [path.slice(srcDir.length), path] as const);

const SIZES_AND_KEYWORDS =
  /^(caption|footnote|subhead|body|title[123]|large|timer|left|center|right|justify|wrap|nowrap|balance|pretty|ellipsis|clip|current|inherit|collapse|separate|solid|dashed|dotted|double|none|hidden|\d.*|t|b|l|r|x|y|[tblrxy]-\d.*|offset-\d+)$/;

/** The colour names a source uses in Tailwind classes that the theme does not define. */
function unknownColours(source: string): string[] {
  const used = [
    ...source.matchAll(
      /(?:^|[\s"'`:])(?:bg|text|border|outline|ring|fill|stroke|decoration|accent|caret)-([a-z]+(?:-[a-z0-9]+)*)(?:\/\d+)?(?=[\s"'`])/g,
    ),
  ].map((match) => match[1] as string);
  return used.filter((name) => !themeColours.has(name) && !SIZES_AND_KEYWORDS.test(name));
}

describe("colour classes in components", () => {
  it("defines the theme colours", () => {
    expect(themeColours.has("ink")).toBe(true);
    expect(themeColours.has("accent-tint")).toBe(true);
  });

  it("would catch a colour the theme does not define", () => {
    expect(unknownColours('<p className="text-slate-500 bg-surface">')).toEqual(["slate-500"]);
  });

  it.each(files)("%s uses only colours the theme defines", (_name, path) => {
    expect(unknownColours(readFileSync(path, "utf8"))).toEqual([]);
  });

  it.each(files)("%s has no hex colour and no dark: variant", (_name, path) => {
    const source = readFileSync(path, "utf8");
    expect(source.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(source.match(/\bdark:/g) ?? []).toEqual([]);
  });
});
