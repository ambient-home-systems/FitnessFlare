import { describe, expect, it } from "vitest";
import { exportTrackName, trackTitle } from "./exports";
import {
  answersProblem,
  autoField,
  delimiterOf,
  exerciseNameKey,
  type ImportAnswers,
  mappingView,
  ownFormatAnswers,
  planImport,
  readClockSeconds,
  readDateCell,
  readImported,
  readMomentCell,
  readNumberCell,
  readTimeCell,
  recordsOfShapes,
  scanText,
  setKindOfWord,
  setShapeOf,
  shapeFits,
} from "./imports";
import { transferHeader } from "./transfer";

// The importers' reading of a file (T2.14): cells in other people's ways of
// writing dates, times and numbers, the scan a mapping screen is drawn from,
// and a row read through a member's mapping.

const answers = (more: Partial<ImportAnswers>): ImportAnswers => ({
  columns: [],
  dateOrder: null,
  decimal: null,
  units: {},
  mealTypes: {},
  setKinds: {},
  ...more,
});

describe("cells", () => {
  it("reads dates in the order asked, and lets a day past 12 settle it", () => {
    expect(readDateCell("2026-10-05", null)).toBe("2026-10-05");
    expect(readDateCell("2026-10-05T07:00:00Z", null)).toBe("2026-10-05");
    expect(readDateCell("05/10/2026", "dmy")).toBe("2026-10-05");
    expect(readDateCell("05/10/2026", "mdy")).toBe("2026-05-10");
    expect(readDateCell("25/10/2026", "mdy")).toBe("2026-10-25");
    expect(readDateCell("10.25.26", null)).toBe("2026-10-25");
    // Unanswered and either way round: not guessed.
    expect(readDateCell("05/10/2026", null)).toBeNull();
    expect(readDateCell("31/02/2026", "dmy")).toBeNull();
    expect(readDateCell("yesterday", "dmy")).toBeNull();
  });

  it("reads times in 24 and 12 hours", () => {
    expect(readTimeCell("7:05")).toBe("07:05");
    expect(readTimeCell("19:30:15")).toBe("19:30");
    expect(readTimeCell("7:05 pm")).toBe("19:05");
    expect(readTimeCell("12:10 a.m.")).toBe("00:10");
    expect(readTimeCell("25:00")).toBeNull();
    expect(readTimeCell("13:00 pm")).toBeNull();
  });

  it("reads a moment with a zone as it says, and one without on the member's clock", () => {
    expect(readMomentCell("2026-10-05T06:45:00Z", null, "America/New_York")).toBe(
      "2026-10-05T06:45:00.000Z",
    );
    expect(readMomentCell("2026-10-05T08:45:00+02:00", null, "UTC")).toBe(
      "2026-10-05T06:45:00.000Z",
    );
    // New York is four hours behind UTC in October, five in December.
    expect(readMomentCell("2026-10-05 06:45", null, "America/New_York")).toBe(
      "2026-10-05T10:45:00.000Z",
    );
    expect(readMomentCell("05/12/2026 6:45 pm", "dmy", "America/New_York")).toBe(
      "2026-12-05T23:45:00.000Z",
    );
    expect(readMomentCell("not a moment", null, "UTC")).toBeNull();
  });

  it("reads numbers by their decimal mark, and leaves what is not one as it is", () => {
    expect(readNumberCell("70,25", "comma")).toBe("70.25");
    expect(readNumberCell("1.234,5", "comma")).toBe("1234.5");
    expect(readNumberCell("1,234.5", "point")).toBe("1234.5");
    expect(readNumberCell(" 2 500 ", null)).toBe("2500");
    expect(readNumberCell("=1+1", "point")).toBe("=1+1");
  });
});

describe("scanning a file", () => {
  it("finds its delimiter from its first line", () => {
    expect(delimiterOf("a,b,c")).toBe(",");
    expect(delimiterOf("a;b;c")).toBe(";");
    expect(delimiterOf("a\tb\tc")).toBe("\t");
  });

  it("keeps a column's first values and asks what a file cannot answer", () => {
    const scan = scanText("Datum;Gewicht (lb);Kommentar\n05/10/2026;154,5;x\n06/10/2026;154,1;y\n");
    expect(scan.delimiter).toBe(";");
    expect(scan.rows).toBe(2);
    expect(scan.columns[0]?.samples).toEqual(["05/10/2026", "06/10/2026"]);
    const view = mappingView("weight", scan, []);
    expect(view.ownFormat).toBe(false);
    expect(view.questions.map((q) => q.kind)).toEqual(["dateOrder", "decimal"]);
  });

  it("matches a file in this app's own format whole, with no questions", () => {
    const header = transferHeader("weight").join(",");
    const scan = scanText(`${header}\n2026-10-05,70.25\n`);
    const view = mappingView("weight", scan, []);
    expect(view.ownFormat).toBe(true);
    expect(view.questions).toEqual([]);
    expect(ownFormatAnswers("weight", scan, [])?.columns).toEqual(["date", "weight_kg"]);
  });

  it("matches common headers by name", () => {
    expect(autoField("weight", "Date")).toBe("date");
    expect(autoField("diary", "Calories")).toBe("energy_kcal");
    expect(autoField("water", "Nonsense")).toBeNull();
  });
});

describe("a row through a mapping", () => {
  it("reads a generic weight row in day-month order, a decimal comma and pounds", () => {
    const mapping = answers({
      columns: ["date", "weight_kg", null],
      dateOrder: "dmy",
      decimal: "comma",
      units: { weight_kg: "lb" },
    });
    expect(answersProblem("weight", 3, mapping)).toBeNull();
    const plan = planImport("weight", mapping, "UTC");
    const row = readImported(
      plan as typeof plan & { kind: "weight" },
      ["05/10/2026", "154,5", "x"],
      2,
    );
    expect(row.ok).toBe(true);
    if (!row.ok) return;
    expect(row.row.date).toBe("2026-10-05");
    expect(row.row.weightKg).toBeCloseTo(154.5 * 0.45359237, 9);
  });

  it("says why a row cannot be read", () => {
    const plan = planImport("weight", answers({ columns: ["date", "weight_kg"] }), "UTC");
    const typed = plan as typeof plan & { kind: "weight" };
    expect(readImported(typed, ["someday", "70"], 2)).toEqual({
      ok: false,
      reason: { why: "date" },
    });
    expect(readImported(typed, ["2026-10-05", "seventy"], 3)).toMatchObject({
      ok: false,
      reason: { why: "notNumber", field: "weight_kg" },
    });
    expect(readImported(typed, ["2026-10-05", ""], 4)).toMatchObject({
      ok: false,
      reason: { why: "missing", field: "weight_kg" },
    });
  });

  it("refuses a mapping that leaves out what the kind needs, or names a column twice", () => {
    expect(answersProblem("weight", 2, answers({ columns: ["date", null] }))).not.toBeNull();
    expect(answersProblem("weight", 2, answers({ columns: ["date", "date"] }))).not.toBeNull();
  });

  it("makes a diary of meal totals one serving a row, the meal its food", () => {
    const plan = planImport("diary", answers({ columns: ["date", "meal", "energy_kcal"] }), "UTC");
    const row = readImported(
      plan as typeof plan & { kind: "diary" },
      ["2026-10-05", "Lunch", "640"],
      2,
    );
    expect(row).toMatchObject({
      ok: true,
      row: {
        date: "2026-10-05",
        meal: "Lunch",
        food: "Lunch",
        amount: 1,
        unit: "serving",
        nutrients: { energy: 640 },
      },
    });
  });
});

// T3.26: training's files (feature spec §74).

describe("a workout file", () => {
  it("reads a set in pounds and kilometres, a kind of set by the member's word, and a clock's time", () => {
    const mapping = answers({
      columns: ["date", "exercise", "set_kind", "weight_kg", "reps", "seconds", "distance_m"],
      units: { weight_kg: "lb", distance_m: "km" },
      setKinds: { Top: "work" },
    });
    expect(answersProblem("workouts", 7, mapping)).toBeNull();
    const plan = planImport("workouts", mapping, "UTC") as ReturnType<typeof planImport> & {
      kind: "workouts";
    };
    const row = readImported(plan, ["2026-10-06", "Sled push", "Top", "90", "", "1:05", "0.02"], 2);
    expect(row.ok).toBe(true);
    if (!row.ok) return;
    expect(row.row.setKind).toBe("work");
    expect(row.row.weightKg).toBeCloseTo(90 * 0.45359237, 9);
    expect(row.row.seconds).toBe(65);
    expect(row.row.distanceM).toBeCloseTo(20, 9);
    // A word that is neither the member's nor one this app knows is out of range.
    expect(
      readImported(plan, ["2026-10-06", "Sled push", "Heavy", "90", "", "", ""], 3),
    ).toMatchObject({ ok: false, reason: { why: "range", field: "set_kind" } });
    expect(
      readImported(plan, ["2026-10-06", "Sled push", "warm-up", "45", "5", "", ""], 4),
    ).toMatchObject({ ok: true, row: { setKind: "warmup" } });
  });

  it("needs an exercise and one of weight, reps, time or distance", () => {
    expect(
      answersProblem("workouts", 2, answers({ columns: ["date", "exercise"] })),
    ).not.toBeNull();
    expect(
      answersProblem("workouts", 3, answers({ columns: ["date", "exercise", "reps"] })),
    ).toBeNull();
  });

  it("names a set's shape, and what an exercise made from a name records", () => {
    expect(setShapeOf({ weightKg: 600, reps: 5, seconds: null, distanceM: null })).toBe("hr");
    expect(setShapeOf({ weightKg: -10, reps: 8, seconds: null, distanceM: null })).toBe("nr");
    expect(setShapeOf({ weightKg: null, reps: null, seconds: 60, distanceM: null })).toBe("t");
    expect(shapeFits("hr", "weight_reps")).toBe(true);
    expect(shapeFits("hr", "time")).toBe(false);
    expect(shapeFits("nr", "weighted_reps")).toBe(true);
    expect(recordsOfShapes({ hr: 10, r: 2 })).toBe("weight_reps");
    expect(recordsOfShapes({ t: 6 })).toBe("time");
    expect(recordsOfShapes({ td: 3 })).toBe("distance_time");
  });

  it("matches a name whatever its capitals, accents or spaces, and reads a kind of set's words", () => {
    expect(exerciseNameKey("  Développé   Couché ")).toBe(exerciseNameKey("developpe couche"));
    expect(exerciseNameKey("Bench Press")).not.toBe(exerciseNameKey("Bench presses"));
    expect(setKindOfWord("Warm up")).toBe("warmup");
    expect(setKindOfWord("Drop set")).toBe("drop");
    expect(setKindOfWord("Top")).toBeNull();
  });

  it("reads a clock's length", () => {
    expect(readClockSeconds("1:02:03")).toBe(3723);
    expect(readClockSeconds("45:10")).toBe(2710);
    expect(readClockSeconds("1:75:00")).toBeNull();
    expect(readClockSeconds("90")).toBeNull();
  });
});

describe("an activities file", () => {
  it("reads a sport from its word, and a typed energy as typed", () => {
    const mapping = answers({
      columns: ["date", "started_at", "sport", "moving_seconds", "distance_m", "energy_kcal"],
      units: { distance_m: "mi", energy_kcal: "kcal" },
    });
    const plan = planImport("activities", mapping, "UTC") as ReturnType<typeof planImport> & {
      kind: "activities";
    };
    const row = readImported(
      plan,
      ["2026-10-06", "2026-10-06 07:30", "Running", "31:12", "3.1", "320"],
      2,
    );
    expect(row.ok).toBe(true);
    if (!row.ok) return;
    expect(row.row.sport).toBe("run");
    expect(row.row.movingSeconds).toBe(1872);
    expect(row.row.distanceM).toBeCloseTo(3.1 * 1609.344, 6);
    expect(row.row.energyKcal).toBe(320);
    expect(row.row.energySource).toBe("typed");
  });
});

describe("tracks in the export", () => {
  it("names each track by day and name, once, and titles one the app names", () => {
    const taken = new Set<string>();
    expect(exportTrackName("2026-10-06", "Lakeside loop", taken)).toBe(
      "tracks/2026-10-06-lakeside-loop.gpx",
    );
    expect(exportTrackName("2026-10-06", "Lakeside loop", taken)).toBe(
      "tracks/2026-10-06-lakeside-loop-2.gpx",
    );
    expect(exportTrackName("2026-10-06", "!!!", taken)).toBe("tracks/2026-10-06-activity.gpx");
    expect(trackTitle(null, "run", 7)).toBe("Morning run");
    expect(trackTitle("", "other", 22)).toBe("Night activity");
    expect(trackTitle("Lakeside loop", "run", 7)).toBe("Lakeside loop");
  });
});
