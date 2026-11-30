import { describe, expect, it } from "vitest";
import { LocalDate } from "./dates";

describe("LocalDate", () => {
  it.each(["2026-11-30", "2024-02-29", "2026-01-01"])("takes %s", (value) => {
    expect(LocalDate.parse(value)).toBe(value);
  });

  it.each([
    "2026-02-29",
    "2026-13-01",
    "2026-11-31",
    "2026-1-1",
    "2026-11-30T00:00:00Z",
    "30/11/2026",
    "",
  ])("refuses %j", (value) => {
    expect(LocalDate.safeParse(value).success).toBe(false);
  });
});
