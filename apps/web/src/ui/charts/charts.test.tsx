import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { BarChart } from "./BarChart";
import { bands, barPath, slotAt, stepMark, steppedPath, valueAxis } from "./geometry";
import { LineChart } from "./LineChart";

afterEach(cleanup);

describe("the value axis", () => {
  it("starts bars at zero and puts at most three lines across", () => {
    const axis = valueAxis([1650, 2900, 2140], 160);
    expect(axis.ticks[0]).toBe(0);
    expect(axis.ticks.length).toBeLessThanOrEqual(3);
    expect(axis.ticks.length).toBeGreaterThanOrEqual(2);
    // The tallest bar is near the top of the plot, not left at half height.
    expect(axis.y(2900)).toBeLessThan(30);
    expect(axis.y(0)).toBeGreaterThan(150);
  });

  it("fits a line's values without starting at zero", () => {
    const axis = valueAxis([82.1, 81.4, 83.0], 160, { fromZero: false });
    expect(axis.ticks.every((tick) => tick > 80)).toBe(true);
    expect(axis.ticks.length).toBeGreaterThanOrEqual(2);
  });

  it("keeps a fixed scale, such as mood's 1 to 5, with its ends and middle", () => {
    expect(valueAxis([3], 120, { fixed: [1, 5] }).ticks).toEqual([1, 3, 5]);
  });

  it("gives a single value room either way", () => {
    const axis = valueAxis([50], 100, { fromZero: false });
    expect(axis.y(50)).toBeGreaterThan(6);
    expect(axis.y(50)).toBeLessThan(94);
  });
});

describe("slots across the chart", () => {
  it("finds the slot under a finger, and none on an empty chart", () => {
    expect(slotAt(0, 30, 300)).toBe(0);
    expect(slotAt(155, 30, 300)).toBe(15);
    expect(slotAt(400, 30, 300)).toBe(29);
    expect(slotAt(-5, 30, 300)).toBe(0);
    expect(slotAt(10, 0, 300)).toBeNull();
  });

  it("moves the mark a slot at a time from the keyboard", () => {
    expect(stepMark(null, "ArrowRight", 7)).toBe(0);
    expect(stepMark(null, "ArrowLeft", 7)).toBe(6);
    expect(stepMark(3, "ArrowRight", 7)).toBe(4);
    expect(stepMark(6, "ArrowRight", 7)).toBe(6);
    expect(stepMark(0, "ArrowLeft", 7)).toBe(0);
    expect(stepMark(3, "End", 7)).toBe(6);
    expect(stepMark(3, "Home", 7)).toBe(0);
    expect(stepMark(3, "a", 7)).toBe(3);
  });

  it("keeps a bar between 1.5 and 24 pixels wide", () => {
    expect(bands(365, 300).barWidth).toBe(1.5);
    expect(bands(3, 300).barWidth).toBe(24);
  });
});

describe("paths", () => {
  it("draws a goal flat across each slot, stepping where it changes and breaking where there is none", () => {
    const y = (v: number) => 100 - v;
    const path = steppedPath([10, 10, 20, null, 20], (i) => i * 10, 10, y);
    expect(path).toBe("M0.0,90.0 H10.0 V90.0 H20.0 V80.0 H30.0 M40.0,80.0 H50.0");
  });

  it("rounds a bar's top corners only, never past its height", () => {
    expect(barPath(0, 98, 10, 100)).toContain("Q0,98 2,98");
    expect(barPath(0, 50, 10, 100).startsWith("M0,100")).toBe(true);
  });
});

function Marked({ values }: { values: (number | null)[] }) {
  const [mark, setMark] = useState<number | null>(null);
  return (
    <>
      <p data-testid="mark">{mark === null ? "none" : String(mark)}</p>
      <BarChart
        values={values}
        tick={String}
        summary="Energy, the last 3 days."
        dates={["1 Nov", "2 Nov", "3 Nov"]}
        mark={mark}
        onMark={setMark}
      />
    </>
  );
}

describe("a chart", () => {
  it("is one image with its summary to a screen reader", () => {
    render(<Marked values={[1, null, 3]} />);
    const chart = screen.getByRole("img", { name: "Energy, the last 3 days." });
    expect(chart.getAttribute("tabindex")).toBe("0");
    expect(chart.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("leaves a day with nothing logged as a gap, never a zero bar", () => {
    render(<Marked values={[1, null, 3]} />);
    expect(screen.getByRole("img").querySelectorAll("path")).toHaveLength(2);
  });

  it("moves its mark with the arrow keys and clears it on Escape and when it loses focus", () => {
    render(<Marked values={[1, 2, 3]} />);
    const chart = screen.getByRole("img");
    fireEvent.keyDown(chart, { key: "ArrowRight" });
    expect(screen.getByTestId("mark").textContent).toBe("0");
    fireEvent.keyDown(chart, { key: "ArrowRight" });
    expect(screen.getByTestId("mark").textContent).toBe("1");
    fireEvent.keyDown(chart, { key: "Escape" });
    expect(screen.getByTestId("mark").textContent).toBe("none");
    fireEvent.keyDown(chart, { key: "End" });
    fireEvent.blur(chart);
    expect(screen.getByTestId("mark").textContent).toBe("none");
  });

  it("marks while pressed and clears when the finger lifts", () => {
    render(<Marked values={[1, 2, 3]} />);
    const chart = screen.getByRole("img");
    fireEvent.pointerDown(chart, { clientX: 5, pointerId: 1 });
    expect(screen.getByTestId("mark").textContent).toBe("0");
    fireEvent.pointerUp(chart, { pointerId: 1 });
    expect(screen.getByTestId("mark").textContent).toBe("none");
  });
});

describe("a line chart", () => {
  it("fits its smoothed line as well as its points, so the line never leaves the plot (T2.22)", () => {
    // Weight's line carries the days before the range: here it starts well above every point.
    render(
      <LineChart
        points={[{ value: 181 }, { value: 180.8 }, { value: 180.6 }]}
        smooth={[182.4, 181.6, 180.9]}
        tick={String}
        summary="Weight, the last 3 days."
        dates={["1 Nov", "2 Nov", "3 Nov"]}
        mark={null}
        onMark={() => {}}
      />,
    );
    const line = screen.getByRole("img").querySelector("path[fill='none']");
    const ys = [...(line?.getAttribute("d") ?? "").matchAll(/[MLC ,]?(-?[\d.]+),(-?[\d.]+)/g)].map(
      (m) => Number(m[2]),
    );
    expect(ys.length).toBeGreaterThan(0);
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(160);
    }
  });
});
