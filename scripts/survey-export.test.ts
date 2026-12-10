// The export survey (T2.1) on invented files: it counts, finds the span of
// dates and matches headers by name, prints no cell but the dates, writes no
// file and reaches for no network.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NUTRIENTS } from "../packages/schema/src/nutrients";
import {
  dateOf,
  match,
  NUTRIENT_COLUMNS,
  normalise,
  survey,
  surveyFile,
} from "./survey-export.mjs";

const script = fileURLToPath(new URL("./survey-export.mjs", import.meta.url));

// Every cell below that is not a date carries a word that must never be printed.
const SECRET = "zebracorn";

let folder: string;

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "survey-export-"));
  writeFileSync(
    join(folder, "diary.csv"),
    [
      "﻿date,meal,food,Calories,Protein (g),Carbohydrates,Fat,Wobble score",
      `2025-03-02,Breakfast,"${SECRET} oats, rolled",310,11,54,6,${SECRET}1`,
      `2024-11-30T08:00:00Z,Lunch,"${SECRET} ""soup""\nwith bread",420,18,40,19,${SECRET}2`,
      `2026-01-15,Dinner,${SECRET} rice,600,20,90,12,${SECRET}3`,
      "",
    ].join("\r\n"),
  );
  mkdirSync(join(folder, "body"));
  writeFileSync(
    join(folder, "body", "weights.csv"),
    [`When;Weight;Mystery`, `03/04/2025;81.2;${SECRET}`, `04/04/2025;81.0;${SECRET};extra`].join(
      "\n",
    ),
  );
  writeFileSync(join(folder, "notes.txt"), `${SECRET} is not a CSV file`);
});

afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe("the script's lists", () => {
  it("has every key of the shared nutrient list, with its unit", () => {
    expect(NUTRIENT_COLUMNS).toEqual(NUTRIENTS.map((n) => [n.key, n.unit]));
  });

  it("matches this app's names and the generic words, by name only", () => {
    expect(match("energy_kcal")).toEqual({ field: "energy", by: "name" });
    expect(match("amount_ml")).toEqual({ field: "water", by: "name" });
    expect(match("asleep_minutes")).toEqual({ field: "asleep_minutes", by: "name" });
    expect(match("vitamin_b12_ug")).toEqual({ field: "vitaminB12", by: "name" });
    expect(match("Date")).toEqual({ field: "date", by: "name" });
    expect(match("Calories")).toEqual({ field: "energy", by: "word" });
    expect(match("Saturated Fat (g)")).toEqual({ field: "saturatedFat", by: "word" });
    expect(match("Wobble score")).toBeUndefined();
    expect(normalise("﻿Protein [g]")).toBe("protein");
  });

  it("reads ISO dates, and slash dates without guessing their order", () => {
    expect(dateOf("2025-03-02")).toBe("2025-03-02");
    expect(dateOf("2025-03-02T10:00:00Z")).toBe("2025-03-02");
    expect(dateOf("2025-13-02")).toBeUndefined();
    expect(dateOf("03/04/2025")).toBe("slash");
    expect(dateOf("310")).toBeUndefined();
  });
});

describe("surveyFile", () => {
  it("counts rows, keeps quoted line breaks and doubled quotes inside a field", async () => {
    const result = await surveyFile(join(folder, "diary.csv"));
    expect(result.rows).toBe(3);
    expect(result.ragged).toBe(0);
    expect(result.columns).toHaveLength(8);
    expect(result.columns[0]).toMatchObject({
      header: "date",
      dates: { iso: 3, first: "2024-11-30", last: "2026-01-15" },
    });
  });

  it("finds the delimiter and counts rows with a different number of fields", async () => {
    const result = await surveyFile(join(folder, "body", "weights.csv"));
    expect(result.delimiter).toBe("semicolon");
    expect(result.rows).toBe(2);
    expect(result.ragged).toBe(1);
  });
});

describe("the report", () => {
  it("reports each file and whether it has energy and macros by day", async () => {
    const report = await survey(folder);
    expect(report).toContain("2 CSV files");
    expect(report).toContain("8 columns, 3 rows");
    expect(report).toContain("Dates from 2024-11-30 to 2026-01-15, in 1 column");
    expect(report).toContain("Generic words: Calories → energy");
    expect(report).toContain("Other headers: Wobble score");
    expect(report).toContain("Energy and macros by day: yes");
    expect(report).toContain("day and month order unknown");
    expect(report).toContain("Energy and macros by day: no");
    expect(report).toContain("1 file has each entry's date, energy and macros");
  });

  it("hides the other headers when asked", async () => {
    const report = await survey(folder, { hideHeaders: true });
    expect(report).not.toContain("Wobble");
    expect(report).toContain("Other headers: 1, hidden");
  });

  it("prints no cell and writes no file when run", () => {
    const before = readdirSync(folder, { recursive: true }).sort();
    const run = spawnSync(process.execPath, [script, folder], { encoding: "utf8" });
    expect(run.status).toBe(0);
    expect(run.stderr).toBe("");
    expect(run.stdout).not.toContain(SECRET);
    for (const cell of ["310", "Breakfast", "81.2", "rolled"])
      expect(run.stdout).not.toContain(cell);
    expect(readdirSync(folder, { recursive: true }).sort()).toEqual(before);
  });

  it("says so when there is no CSV file, and refuses a missing argument", () => {
    const empty = mkdtempSync(join(tmpdir(), "survey-empty-"));
    try {
      const run = spawnSync(process.execPath, [script, empty], { encoding: "utf8" });
      expect(run.stdout).toContain("No .csv files");
      expect(spawnSync(process.execPath, [script], { encoding: "utf8" }).status).toBe(2);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  it("imports nothing that could reach a network", () => {
    const source = readFileSync(script, "utf8");
    const imports = [...source.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    expect(imports.sort()).toEqual(["node:fs", "node:path", "node:url"]);
    expect(source).not.toMatch(
      /\bfetch\(|XMLHttpRequest|WebSocket|node:(?:http|https|net|dgram|child_process)/,
    );
  });
});
