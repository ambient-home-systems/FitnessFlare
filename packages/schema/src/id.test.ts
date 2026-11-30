import { describe, expect, it } from "vitest";
import { Id, newId } from "./id";

describe("newId", () => {
  it("makes a version 7 UUID that the Id schema accepts", () => {
    const id = newId();

    expect(Id.safeParse(id).success).toBe(true);
    expect(id[14]).toBe("7");
  });

  it("puts the time first, so a later ID sorts later", () => {
    const earlier = newId(Date.UTC(2026, 10, 30, 12, 0, 0));
    const later = newId(Date.UTC(2026, 10, 30, 12, 0, 1));

    expect(earlier < later).toBe(true);
    expect(earlier.slice(0, 13)).toBe("01a22c53-8200");
  });

  it("does not repeat", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newId(0)));

    expect(ids.size).toBe(1000);
  });
});

describe("Id", () => {
  it.each([
    "",
    "not-an-id",
    "019AD4F6-8A00-7000-8000-000000000000",
    "01a22c53-8200-4000-8000-000000000000",
  ])("refuses %j", (value) => {
    expect(Id.safeParse(value).success).toBe(false);
  });
});
