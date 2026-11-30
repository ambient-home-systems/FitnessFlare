import { describe, expect, it } from "vitest";
import { ErrorBody, LIMITS, Name, Note, Timestamp } from "./primitives";

describe("ErrorBody", () => {
  it("accepts a refusal with field issues", () => {
    const body = {
      error: {
        code: "invalid_body",
        message: "The request body is not valid",
        issues: [{ path: ["entries", 0, "amountMl"], message: "Must be positive" }],
      },
    };

    expect(ErrorBody.parse(body)).toEqual(body);
  });

  it("refuses a body without a code", () => {
    expect(ErrorBody.safeParse({ error: { message: "Something went wrong" } }).success).toBe(false);
  });
});

describe("Timestamp", () => {
  it("takes UTC with milliseconds, as the Worker writes it", () => {
    expect(Timestamp.parse("2026-11-30T12:00:00.000Z")).toBe("2026-11-30T12:00:00.000Z");
  });

  it.each(["2026-11-30", "2026-11-30T12:00:00+01:00", "yesterday"])("refuses %j", (value) => {
    expect(Timestamp.safeParse(value).success).toBe(false);
  });
});

describe("Name and Note", () => {
  it("trims what a member typed", () => {
    expect(Name.parse("  Porridge ")).toBe("Porridge");
    expect(Note.parse(" ")).toBe("");
  });

  it("refuses an empty name and anything past its cap", () => {
    expect(Name.safeParse("   ").success).toBe(false);
    expect(Name.safeParse("a".repeat(LIMITS.nameLength + 1)).success).toBe(false);
    expect(Note.safeParse("a".repeat(LIMITS.noteLength + 1)).success).toBe(false);
  });
});
