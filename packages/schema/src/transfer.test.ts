import { describe, expect, it } from "vitest";
import { CsvReader, readCsv } from "./csv";
import { alexTransfer, alexWaterCsvByHand } from "./fixtures";
import { NUTRIENTS } from "./nutrients";
import {
  FORMAT_FILES,
  type FormatFile,
  matchHeader,
  nutrientColumnName,
  readRow,
  TRANSFER_COLUMNS,
  TRANSFER_ROWS,
  type TransferRow,
  transferColumnNames,
  transferHeader,
  transferLines,
  writeRow,
} from "./transfer";

/** A file's text, as a download writes it. */
function write<F extends FormatFile>(file: F, rows: TransferRow<F>[]): string {
  return [...transferLines(file, rows)].join("");
}

/** A file's rows, read back as an importer would, the text fed in chunks of `size`. */
function read<F extends FormatFile>(file: F, text: string, size = 7) {
  const reader = new CsvReader();
  const records: string[][] = [];
  for (let i = 0; i < text.length; i += size) records.push(...reader.push(text.slice(i, i + size)));
  records.push(...reader.end());
  const [header = [], ...body] = records;
  const match = { ...matchHeader(file, header), file };
  return { match, results: body.map((cells) => readRow(match, cells)) };
}

function issuesOf<F extends FormatFile>(file: F, fields: Record<string, string>) {
  const header = Object.keys(fields);
  const match = { ...matchHeader(file, header), file };
  expect(match.missing).toEqual([]);
  const result = readRow(match, Object.values(fields));
  return result.ok ? [] : result.issues;
}

describe("the columns", () => {
  it("are this project's own snake_case names, none twice in a file", () => {
    for (const file of FORMAT_FILES) {
      const header = transferHeader(file);
      for (const name of header) expect(name).toMatch(/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/);
      expect(new Set(header).size).toBe(header.length);
    }
  });

  it("give every built-in nutrient a column named for its unit, in the diary and the foods", () => {
    expect(nutrientColumnName("energy")).toBe("energy_kcal");
    expect(nutrientColumnName("saturatedFat")).toBe("saturated_fat_g");
    expect(nutrientColumnName("vitaminB12")).toBe("vitamin_b12_ug");
    expect(nutrientColumnName("sodium")).toBe("sodium_mg");
    for (const file of ["diary", "foods"] as const) {
      const nutrientColumns = TRANSFER_COLUMNS[file].filter((c) => c.nutrient);
      expect(nutrientColumns.map((c) => c.nutrient)).toEqual(NUTRIENTS.map((n) => n.key));
      expect(nutrientColumns.filter((c) => c.required).map((c) => c.name)).toEqual(["energy_kcal"]);
    }
  });

  it("are listed once each, sorted, for the export survey to match against", () => {
    const names = transferColumnNames();
    expect(names).toEqual([...new Set(names)].sort());
    for (const name of ["date", "amount_ml", "weight_kg", "energy_kcal", "stages", "basis_unit"]) {
      expect(names).toContain(name);
    }
  });

  it("have a row field for every column, and a column for every row field (the fixtures set every field)", () => {
    for (const file of FORMAT_FILES) {
      const camel = TRANSFER_COLUMNS[file]
        .filter((c) => !c.nutrient)
        .map((c) => c.name.replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase()));
      const hasNutrients = TRANSFER_COLUMNS[file].some((c) => c.nutrient);
      const fields = Object.keys(alexTransfer[file][0] ?? {});
      expect(new Set(fields)).toEqual(new Set([...camel, ...(hasNutrients ? ["nutrients"] : [])]));
    }
  });
});

describe("the fixtures", () => {
  it.each(FORMAT_FILES)("%s: every row validates", (file) => {
    expect(alexTransfer[file].length).toBeGreaterThan(0);
    for (const row of alexTransfer[file]) expect(TRANSFER_ROWS[file].parse(row)).toEqual(row);
  });
});

describe("writing and reading back", () => {
  it.each(FORMAT_FILES)("%s: reads back equal, a chunk at a time", (file) => {
    const rows = alexTransfer[file] as TransferRow<typeof file>[];
    const { match, results } = read(file, write(file, rows));
    expect(match.ok).toBe(true);
    expect(match.unknown).toEqual([]);
    expect(results).toEqual(rows.map((row) => ({ ok: true, row })));
  });

  it("keeps full precision", () => {
    const [soup] = alexTransfer.diary.filter((row) => row.food === "Lentil soup");
    const text = write("diary", alexTransfer.diary);
    expect(text).toContain(String(266 + 1 / 3));
    const back = read("diary", text).results.find((r) => r.ok && r.row.food === "Lentil soup");
    expect(back?.ok && back.row.nutrients.energy).toBe(soup?.nutrients.energy);
  });

  it("writes a name that looks like a formula with a leading apostrophe, and reads it back without", () => {
    const text = write("foods", alexTransfer.foods);
    expect(text).toContain(`"'=Tea ""green"", loose"`);
    const tea = read("foods", text).results.find((r) => r.ok && r.row.name.startsWith("="));
    expect(tea?.ok && tea.row.name).toBe('=Tea "green", loose');
  });

  it("writes the header first and ends every line in CRLF", () => {
    const text = write("weight", alexTransfer.weight);
    expect(text).toBe("date,weight_kg\r\n2026-11-01,72.3\r\n2026-11-02,72.12\r\n");
  });

  it("writes JSON for a night's stages and a mood's tags", () => {
    const cells = writeRow("mood", alexTransfer.mood[0] as TransferRow<"mood">);
    expect(cells[transferHeader("mood").indexOf("tags")]).toBe('["rested","busy"]');
  });
});

describe("matchHeader", () => {
  it("finds columns by name in any order, ignoring case and space, and leaves out the others", () => {
    const records = readCsv(alexWaterCsvByHand);
    const match = matchHeader("water", records[0] ?? []);
    expect(match.ok).toBe(true);
    expect(match.columns.map((c) => c?.name ?? null)).toEqual([
      "logged_at",
      "amount_ml",
      null,
      "date",
    ]);
    expect(match.unknown).toEqual(["source"]);
    const rows = records.slice(1).map((cells) => readRow(match, cells));
    expect(rows).toEqual([
      {
        ok: true,
        row: { date: "2026-11-01", amountMl: 250, loggedAt: "2026-11-01T09:00:00.000Z" },
      },
      { ok: true, row: { date: "2026-11-02", amountMl: 500, loggedAt: null } },
    ]);
  });

  it("names a required column that is missing, and one named twice", () => {
    expect(matchHeader("diary", ["date", "food", "amount", "unit"])).toMatchObject({
      ok: false,
      missing: ["meal", "energy_kcal"],
    });
    expect(matchHeader("weight", ["date", "weight_kg", "Weight_kg"])).toMatchObject({
      ok: false,
      duplicate: ["weight_kg"],
    });
  });

  it("refuses to read rows under a header that does not match", () => {
    const match = matchHeader("weight", ["date"]);
    expect(() => readRow(match, ["2026-11-01"])).toThrow();
  });
});

describe("a row that cannot be read", () => {
  it("names the column of a cell that is not a number, or not JSON", () => {
    expect(issuesOf("weight", { date: "2026-11-01", weight_kg: "72,3" })).toEqual([
      { column: "weight_kg", message: "Not a number", code: "notNumber" },
    ]);
    expect(issuesOf("mood", { date: "2026-11-01", time: "09:00", tags: "[rested" })).toEqual([
      { column: "tags", message: "Not JSON", code: "notJson" },
    ]);
  });

  it("names a required cell left empty, and a date that is not one", () => {
    const issues = issuesOf("water", { date: "2026-02-30", amount_ml: "" });
    expect(issues.map((i) => i.column).sort()).toEqual(["amount_ml", "date"]);
    expect(issues.find((i) => i.column === "amount_ml")?.code).toBe("missing");
    expect(issues.find((i) => i.column === "date")?.code).toBe("invalid");
  });

  it("needs energy in a diary row, by its column", () => {
    const issues = issuesOf("diary", {
      date: "2026-11-01",
      meal: "Lunch",
      food: "Soup",
      amount: "1",
      unit: "bowl",
      energy_kcal: "",
      protein_g: "4",
    });
    expect(issues).toEqual([
      { column: "energy_kcal", message: "Energy is needed", code: "missing" },
    ]);
  });

  it("refuses a negative nutrient, and a meal's name without its servings", () => {
    const base = {
      date: "2026-11-01",
      meal: "Lunch",
      food: "Soup",
      amount: "1",
      unit: "bowl",
      energy_kcal: "90",
    };
    expect(issuesOf("diary", { ...base, fat_g: "-1" }).map((i) => i.column)).toEqual(["fat_g"]);
    expect(
      issuesOf("diary", { ...base, from_meal: "Soup and bread" }).map((i) => i.column),
    ).toEqual(["meal_servings"]);
  });

  it("checks a reading against its kind", () => {
    const at = { date: "2026-11-01" };
    expect(
      issuesOf("measurements", { ...at, kind: "bloodPressure", value: "76", value2: "118" }),
    ).toEqual([{ column: "value2", message: "pairOrder", code: "invalid" }]);
    expect(issuesOf("measurements", { ...at, kind: "bloodPressure", value: "118" })).toEqual([
      { column: "value2", message: "value2Needed", code: "missing" },
    ]);
    expect(issuesOf("measurements", { ...at, kind: "waist", value: "34", unit: "in" })).toEqual([
      { column: "unit", message: "Stored in cm", code: "invalid" },
    ]);
    expect(issuesOf("measurements", { ...at, kind: "waist", value: "3000" })).toEqual([
      { column: "value", message: "valueOutOfRange", code: "invalid" },
    ]);
    expect(issuesOf("measurements", { ...at, kind: "steps", value: "10.5" })).toEqual([
      { column: "value", message: "wholeNumber", code: "invalid" },
    ]);
    expect(
      issuesOf("measurements", { ...at, kind: "waist", value: "80", method: "deurenberg" }),
    ).toEqual([{ column: "method", message: "methodNotTaken", code: "invalid" }]);
    expect(
      issuesOf("measurements", { ...at, kind: "kneeAngle", value: "80" }).map((i) => i.column),
    ).toEqual(["kind"]);
  });

  it("needs a kind or a category, not both, and a custom reading of one value", () => {
    const at = { date: "2026-11-01" };
    expect(issuesOf("measurements", { ...at, value: "1" }).map((i) => i.column)).toEqual(["kind"]);
    expect(
      issuesOf("measurements", { ...at, kind: "waist", category: "Waist", value: "80" }).map(
        (i) => i.column,
      ),
    ).toEqual(["kind"]);
    expect(
      issuesOf("measurements", { ...at, category: "Grip", value: "31", text: "strong" }).map(
        (i) => i.column,
      ),
    ).toEqual(["value"]);
    expect(issuesOf("measurements", { ...at, category: "Grip" }).map((i) => i.column)).toEqual([
      "value",
    ]);
  });

  it("refuses a night that ends before it starts, or minutes past its length", () => {
    const night = { date: "2026-11-01", started_at: "2026-11-01T06:00:00.000Z" };
    expect(
      issuesOf("sleep", { ...night, ended_at: "2026-11-01T05:00:00.000Z" }).map((i) => i.column),
    ).toEqual(["ended_at"]);
    expect(
      issuesOf("sleep", { ...night, ended_at: "2026-11-01T07:00:00.000Z", deep_minutes: "61" }).map(
        (i) => i.column,
      ),
    ).toEqual(["deep_minutes"]);
  });

  it("refuses an empty mood entry, a mood of 6 and a tag twice", () => {
    const at = { date: "2026-11-01", time: "09:00" };
    expect(issuesOf("mood", at).map((i) => i.column)).toEqual(["mood"]);
    expect(issuesOf("mood", { ...at, mood: "6" }).map((i) => i.column)).toEqual(["mood"]);
    expect(issuesOf("mood", { ...at, tags: '["calm","Calm"]' }).map((i) => i.column)).toEqual([
      "tags",
    ]);
  });

  it("refuses a fast that ends before it starts", () => {
    const issues = issuesOf("fasts", {
      date: "2026-11-01",
      started_at: "2026-11-01T20:00:00.000Z",
      ended_at: "2026-11-01T19:00:00.000Z",
    });
    expect(issues.map((i) => i.column)).toEqual(["ended_at"]);
  });

  it("keeps a fast within 30 days and its target to 1 to 168 hours, and a session to at least a minute", () => {
    const fast = { date: "2026-11-01", started_at: "2026-11-01T20:00:00.000Z" };
    expect(issuesOf("fasts", { ...fast, ended_at: "2026-12-01T20:00:00.000Z" })).toEqual([]);
    expect(
      issuesOf("fasts", { ...fast, ended_at: "2026-12-01T20:01:00.000Z" }).map((i) => i.column),
    ).toEqual(["ended_at"]);
    expect(issuesOf("fasts", { ...fast, target_hours: "169" }).map((i) => i.column)).toEqual([
      "target_hours",
    ]);
    expect(issuesOf("fasts", { ...fast, target_hours: "0.5" }).map((i) => i.column)).toEqual([
      "target_hours",
    ]);
    const session = { date: "2026-11-01", time: "07:00", kind: "other" };
    expect(issuesOf("mindfulness", { ...session, minutes: "0.5" }).map((i) => i.column)).toEqual([
      "minutes",
    ]);
  });

  it("needs a counted food's label and plural, and only for a counted food", () => {
    const food = { id: "f1", name: "Egg", basis_amount: "1", energy_kcal: "72" };
    expect(issuesOf("foods", { ...food, basis_unit: "count" }).map((i) => i.column)).toEqual([
      "basis_label",
    ]);
    expect(
      issuesOf("foods", { ...food, basis_unit: "g", basis_label: "egg", basis_plural: "eggs" }).map(
        (i) => i.column,
      ),
    ).toEqual(["basis_label"]);
    expect(
      issuesOf("foods", { ...food, basis_unit: "count", basis_label: "egg", basis_plural: "eggs" }),
    ).toEqual([]);
  });

  it("refuses a set with nothing in it, and a set kind or effort this app does not have", () => {
    const set = { date: "2026-11-01", exercise: "Back squat" };
    expect(issuesOf("workouts", { ...set, reps: "5" })).toEqual([]);
    expect(issuesOf("workouts", set).map((i) => i.column)).toEqual(["reps"]);
    expect(
      issuesOf("workouts", { ...set, reps: "5", set_kind: "amrap" }).map((i) => i.column),
    ).toEqual(["set_kind"]);
    expect(issuesOf("workouts", { ...set, reps: "5", effort: "11" }).map((i) => i.column)).toEqual([
      "effort",
    ]);
    expect(issuesOf("workouts", { ...set, weight_kg: "-501" }).map((i) => i.column)).toEqual([
      "weight_kg",
    ]);
  });

  it("reads a row with no exercise as a workout with no sets, which needs its name (T3.19)", () => {
    const timed = { date: "2026-11-01", workout: "Intervals", workout_kind: "timed" };
    expect(issuesOf("workouts", timed)).toEqual([]);
    expect(issuesOf("workouts", { date: "2026-11-01" }).map((i) => i.column)).toEqual(["workout"]);
    expect(issuesOf("workouts", { ...timed, reps: "5" }).map((i) => i.column)).toEqual([
      "exercise",
    ]);
  });

  it("reads an activity with no name, which the app names (T3.19)", () => {
    expect(
      issuesOf("activities", {
        date: "2026-11-01",
        started_at: "2026-11-01T07:00:00.000Z",
        sport: "run",
        moving_seconds: "1800",
      }),
    ).toEqual([]);
  });

  it("keeps an activity's numbers in their ranges, its elapsed time at least its moving time, and energy with its source", () => {
    const run = {
      date: "2026-11-01",
      started_at: "2026-11-01T07:00:00.000Z",
      sport: "run",
      name: "Run",
      moving_seconds: "1800",
    };
    expect(issuesOf("activities", run)).toEqual([]);
    expect(issuesOf("activities", { ...run, sport: "row" }).map((i) => i.column)).toEqual([
      "sport",
    ]);
    expect(
      issuesOf("activities", { ...run, moving_seconds: "172801" }).map((i) => i.column),
    ).toEqual(["moving_seconds"]);
    expect(
      issuesOf("activities", { ...run, elapsed_seconds: "1799" }).map((i) => i.column),
    ).toEqual(["elapsed_seconds"]);
    expect(issuesOf("activities", { ...run, avg_hr: "251" }).map((i) => i.column)).toEqual([
      "avg_hr",
    ]);
    expect(issuesOf("activities", { ...run, energy_kcal: "300" }).map((i) => i.column)).toEqual([
      "energy_source",
    ]);
  });

  it("reads hostile cells as text and runs nothing", () => {
    const row = readRow(
      {
        ...matchHeader("mindfulness", ["date", "time", "minutes", "kind", "note"]),
        file: "mindfulness",
      },
      ["2026-11-01", "07:00", "10", "other", "=cmd|' /C calc'!A0"],
    );
    expect(row).toEqual({
      ok: true,
      row: {
        date: "2026-11-01",
        time: "07:00",
        minutes: 10,
        kind: "other",
        note: "=cmd|' /C calc'!A0",
      },
    });
  });
});
