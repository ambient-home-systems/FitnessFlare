import { trackOf } from "@fitnessflare/schema";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TrackLine } from "./TrackCard";

// An out-and-back run of 5 km (T3.31's try-out): the end comes back beside the
// start, at the bottom of the drawing, where its name once fell on the scale
// bar, and the third mile's mark sat on the start.
const metresPerDegree = 111_195;
const outAndBack = trackOf(
  Array.from({ length: 1801 }, (_, i) => {
    const run = (5000 / 1800) * i;
    const along = run <= 2500 ? run : 5000 - run;
    const side = run <= 2500 ? 0 : 8;
    const north = along * Math.cos(Math.PI / 6) - side * Math.sin(Math.PI / 6);
    const east = along * Math.sin(Math.PI / 6) + side * Math.cos(Math.PI / 6);
    return {
      t: Date.UTC(2026, 11, 25, 14) + i * 1000,
      lat: 40.768 + north / metresPerDegree,
      lon: -73.9819 + east / (metresPerDegree * Math.cos((40.768 * Math.PI) / 180)),
    };
  }),
);

function drawn() {
  const { container } = render(<TrackLine track={outAndBack} unit="mi" summary="A run" />);
  const svg = container.querySelector("svg");
  if (!svg) throw new Error("No drawing");
  const texts = [...svg.querySelectorAll("text")];
  const named = (word: string) => texts.find((text) => text.textContent === word);
  return { svg, texts, named };
}

describe("the track's line", () => {
  it("keeps the scale bar in a strip of its own, under every name", () => {
    const { svg, named } = drawn();
    const bar = svg.querySelector("g[transform^='translate']");
    const barY = Number(bar?.getAttribute("transform")?.match(/,\s*([\d.]+)\)/)?.[1]);
    const end = named("End");
    const start = named("Start");
    expect(end && start).toBeTruthy();
    // A name's y is its baseline; the bar's text is centred on its line.
    const footnote = 13;
    for (const label of [end, start]) {
      expect(barY - footnote / 2).toBeGreaterThan(Number(label?.getAttribute("y")));
    }
    expect(Number(svg.getAttribute("height"))).toBeGreaterThan(barY);
  });

  it("leaves out a whole-mile mark that would hide the start or the end", () => {
    const { texts } = drawn();
    const marks = texts.map((text) => text.textContent).filter((word) => /^\d+$/.test(word ?? ""));
    // Miles 1 and 2 are out on the line; mile 3 is 0.14 mi from the end.
    expect(marks).toEqual(["1", "2"]);
  });
});
