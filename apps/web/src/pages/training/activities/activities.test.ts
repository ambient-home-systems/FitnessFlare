import { trackOf } from "@fitnessflare/schema";
import { walkWithPause } from "@fitnessflare/schema/fixtures";
import { describe, expect, it } from "vitest";
import { climbText, distanceText, paceText, wholeDistance } from "./format";
import { distanceAlong, projectTrack, samplesOf, scaleBar, wholeMarks } from "./trackGeometry";

describe("an activity's numbers in words (§60.3)", () => {
  it("gives distance to two decimals, and pace or speed by sport", () => {
    expect(distanceText(5005, "mi")).toBe("3.11 mi");
    expect(distanceText(5000, "km")).toBe("5.00 km");
    expect(paceText("run", 1609.344, 599, "mi")).toBe("9:59 /mi");
    expect(paceText("run", 1000, 362, "km")).toBe("6:02 /km");
    expect(paceText("ride", 25_000, 3600, "km")).toBe("25.0 km/h");
    expect(paceText("swim", 100 * 0.9144, 125, "mi")).toBe("2:05 /100 yd");
    expect(paceText("walk", null, 600, "mi")).toBeNull();
  });

  it("ties climb to the distance unit, whole", () => {
    expect(climbText(43.3, "mi")).toBe("142 ft");
    expect(climbText(43.3, "km")).toBe("43 m");
    expect(wholeDistance(0.25, "mi")).toBe("0.25 mi");
  });
});

describe("a track's shape (§66.1)", () => {
  const track = trackOf(walkWithPause());

  it("works the distance out from the places when the device gave none", () => {
    const along = distanceAlong(track);
    expect(along).not.toBeNull();
    // 21 steps of 0.0009° of latitude, about 100 m each.
    expect(along?.at(-1)).toBeCloseTo(21 * 0.0009 * 111_195, -1);
  });

  it("draws north up, fitted into the box", () => {
    const shape = projectTrack(track, 300, 260, 20);
    const first = shape?.points[0];
    const last = shape?.points.at(-1);
    expect(first && last && last.y < first.y).toBe(true);
    expect(shape?.height).toBeLessThanOrEqual(260);
  });

  it("marks each whole kilometre and none past the end", () => {
    const along = distanceAlong(track) ?? [];
    expect(wholeMarks(along, "km").map((m) => m.n)).toEqual([1, 2]);
    expect(wholeMarks(along, "mi")).toHaveLength(Math.floor((along.at(-1) ?? 0) / 1609.344));
  });

  it("picks a round scale bar within its room", () => {
    expect(scaleBar(10, 100, "km")).toEqual({ value: 1, pixels: 100 });
    expect(scaleBar(10, 99, "km").value).toBe(0.5);
  });

  it("samples evenly along the track, first and last included", () => {
    const samples = samplesOf(track, 5);
    expect(samples).toHaveLength(5);
    expect(samples[0]?.index).toBe(0);
    expect(samples.at(-1)?.index).toBe(track.t.length - 1);
  });
});
