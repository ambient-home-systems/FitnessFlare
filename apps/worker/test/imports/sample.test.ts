import { DEFAULT_MEAL_TYPES, newId } from "@fitnessflare/schema";
import { SAMPLE_FILES, sampleHistory } from "@fitnessflare/schema/fixtures";
import { describe, expect, it } from "vitest";
import { type PrepareTools, prepareRow } from "../../src/data";

// The sample history (`pnpm sample-data`) is meant to import whole: every row
// of every file passes the rules an import holds a row to, for an adult
// member with the usual meal types, the day after its last day.

describe("the sample history", () => {
  it("imports without a refused row", async () => {
    const end = "2026-12-15";
    const history = sampleHistory({ end, days: 42, timeZone: "America/Los_Angeles" });
    const mealTypes = DEFAULT_MEAL_TYPES.map((type) => ({ id: newId(), name: type.name }));
    const tools: PrepareTools = {
      jobId: newId(),
      jobTime: Date.parse("2026-12-16T18:00:00Z"),
      now: new Date("2026-12-16T18:00:00Z"),
      context: {
        mealTypes,
        categories: [],
        birthDateOn: () => "1988-04-02",
        shoeOf: () => null,
        ownExercises: 0,
      },
      mealTypeOf: (name) => mealTypes.find((type) => type.name === name)?.id ?? null,
      categoryOf: () => null,
      timeZone: "America/Los_Angeles",
      exerciseOf: () => null,
      exerciseRoom: () => true,
    };
    for (const file of SAMPLE_FILES) {
      const rows = history[file];
      for (const [index, row] of rows.entries()) {
        const prepared = await prepareRow(file, row, index + 2, tools);
        expect(prepared.ok ? null : { file, row, reason: prepared.reason }).toBeNull();
      }
    }
  });
});
