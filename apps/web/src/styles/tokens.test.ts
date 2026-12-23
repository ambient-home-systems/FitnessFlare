// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The contrast of every pairing the design uses, in both themes (T0.10).
// Ported from Recipeflare. Read from disk, in Node: the test runner does not
// load stylesheets.
const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

/** Reads the colour tokens of one theme out of tokens.css. */
function readTheme(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) {
    throw new Error(`No "${selector}" block in tokens.css`);
  }
  const block = css.slice(start, css.indexOf("}", start));
  const tokens = new Map<string, string>();
  for (const match of block.matchAll(/(--ff-[a-z0-9-]+):\s*(#[0-9a-f]{6})\s*;/g)) {
    tokens.set(match[1] as string, match[2] as string);
  }
  return tokens;
}

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** WCAG 2.1 contrast ratio between two colours. */
function contrast(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}

const light = readTheme(":root");
const dark = new Map([...light, ...readTheme(':root[data-theme="dark"]')]);

const BACKGROUNDS = ["--ff-surface", "--ff-surface-sunk", "--ff-ground"];

// Text on its background: WCAG AA asks for 4.5 to 1.
const TEXT_PAIRS: [text: string, background: string][] = [
  ...BACKGROUNDS.flatMap((bg): [string, string][] => [
    ["--ff-ink", bg],
    ["--ff-ink-secondary", bg],
    // Links and the current tab are accent text; the coach's warning is warn text.
    ["--ff-accent", bg],
    ["--ff-warn", bg],
  ]),
  ["--ff-ink", "--ff-accent-tint"],
  ["--ff-on-accent", "--ff-accent"],
  ["--ff-on-accent", "--ff-accent-press"],
  ["--ff-on-danger", "--ff-danger"],
  ["--ff-on-danger", "--ff-danger-press"],
  ["--ff-danger", "--ff-surface"],
  ["--ff-on-notice", "--ff-notice"],
  ["--ff-on-camera", "--ff-camera"],
];

// Lines, bars and rings that carry meaning: WCAG AA asks for 3 to 1.
const GRAPHIC_PAIRS: [mark: string, background: string][] = [
  ["--ff-rule-strong", "--ff-surface"],
  ["--ff-accent", "--ff-surface"],
  ["--ff-accent", "--ff-accent-tint"],
  ["--ff-protein", "--ff-surface"],
  ["--ff-carbs", "--ff-surface"],
  ["--ff-fat", "--ff-surface"],
  // The amber arc that laps the energy ring when the day is over its target (T1.2).
  ["--ff-warn", "--ff-surface"],
  ["--ff-focus", "--ff-surface"],
  ["--ff-focus", "--ff-ground"],
  ["--ff-focus", "--ff-surface-sunk"],
  ["--ff-qr-ink", "--ff-qr-ground"],
  // Trends' charts (T2.11): the member's values in the accent (above), a goal as a
  // quiet line in secondary ink, the macros (above), and the sleep stages.
  ["--ff-ink-secondary", "--ff-surface"],
  ["--ff-sleep-deep", "--ff-surface"],
  ["--ff-sleep-rem", "--ff-surface"],
  ["--ff-sleep-awake", "--ff-surface"],
  // Heart-rate zones (T3.22): five steps of one hue.
  ["--ff-zone-1", "--ff-surface"],
  ["--ff-zone-2", "--ff-surface"],
  ["--ff-zone-3", "--ff-surface"],
  ["--ff-zone-4", "--ff-surface"],
  ["--ff-zone-5", "--ff-surface"],
];

describe.each([
  ["light", light],
  ["dark", dark],
])("%s theme", (_name, theme) => {
  const colour = (token: string) => {
    const value = theme.get(token);
    if (!value) {
      throw new Error(`${token} is not defined as a hex colour`);
    }
    return value;
  };

  it("defines every colour token", () => {
    for (const token of light.keys()) {
      expect(theme.has(token), token).toBe(true);
    }
    expect(light.size).toBeGreaterThanOrEqual(22);
  });

  it.each(TEXT_PAIRS)("%s on %s is readable (4.5 to 1)", (text, background) => {
    expect(contrast(colour(text), colour(background))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(GRAPHIC_PAIRS)("%s on %s is visible (3 to 1)", (mark, background) => {
    expect(contrast(colour(mark), colour(background))).toBeGreaterThanOrEqual(3);
  });
});

describe("the two themes", () => {
  it("differ in every surface and ink colour, so dark is designed and not a copy", () => {
    for (const token of ["--ff-ink", "--ff-surface", "--ff-ground", "--ff-rule", "--ff-accent"]) {
      expect(dark.get(token), token).not.toBe(light.get(token));
    }
  });

  it("keep each macro's colour recognisable from one theme to the other", () => {
    // The same hue, lifted for dark: close enough that protein is always the pink one.
    for (const token of ["--ff-protein", "--ff-carbs", "--ff-fat"]) {
      expect(contrast(light.get(token) as string, dark.get(token) as string), token).toBeLessThan(
        2.2,
      );
    }
  });

  it("keep the three macros apart from each other", () => {
    for (const theme of [light, dark]) {
      const hues = ["--ff-protein", "--ff-carbs", "--ff-fat"].map((t) => theme.get(t));
      expect(new Set(hues).size).toBe(3);
    }
  });
});

describe("the sleep stages", () => {
  it("are four colours apart from each other and from the macros, in both themes", () => {
    for (const theme of [light, dark]) {
      const stages = ["--ff-sleep-deep", "--ff-sleep-rem", "--ff-sleep-awake", "--ff-accent"].map(
        (t) => theme.get(t),
      );
      const macros = ["--ff-protein", "--ff-carbs", "--ff-fat"].map((t) => theme.get(t));
      expect(new Set(stages).size).toBe(4);
      for (const stage of stages) expect(macros).not.toContain(stage);
    }
  });
});

describe("the heart-rate zones", () => {
  const ZONES = ["--ff-zone-1", "--ff-zone-2", "--ff-zone-3", "--ff-zone-4", "--ff-zone-5"];

  it("step away from the card one after another, so zone 5 stands out most, in both themes", () => {
    for (const theme of [light, dark]) {
      const surface = theme.get("--ff-surface") as string;
      const steps = ZONES.map((z) => contrast(theme.get(z) as string, surface));
      for (let i = 1; i < steps.length; i += 1) {
        expect(steps[i] as number).toBeGreaterThan((steps[i - 1] as number) * 1.1);
      }
    }
  });

  it("are not a warning colour, a macro or the danger red", () => {
    for (const theme of [light, dark]) {
      const others = ["--ff-warn", "--ff-danger", "--ff-protein", "--ff-carbs", "--ff-fat"].map(
        (t) => theme.get(t),
      );
      for (const zone of ZONES) expect(others).not.toContain(theme.get(zone));
    }
  });
});

describe("a QR code", () => {
  it("is black on white in both themes, so every scanner reads it", () => {
    for (const theme of [light, dark]) {
      expect(theme.get("--ff-qr-ink")).toBe("#000000");
      expect(theme.get("--ff-qr-ground")).toBe("#ffffff");
    }
  });
});

describe("the scrim behind a sheet", () => {
  it("is defined for both themes", () => {
    expect(css.match(/--ff-scrim:\s*rgb\([^)]+\);/g)).toHaveLength(2);
  });
});

describe("sizes", () => {
  it("makes the smallest touch target 44 px, in pixels so a small text setting cannot shrink it", () => {
    expect(css).toMatch(/--ff-touch:\s*44px;/);
  });

  it("sets body text in rem, so it follows the text-size setting", () => {
    expect(css).toMatch(/--ff-text-body:\s*1rem;/);
  });
});
