import { describe, expect, it } from "vitest";
import { newId } from "./id";
import { LIMITS } from "./primitives";
import { CreateWaterEntryRequest, UpdateWaterEntryRequest } from "./water";

describe("CreateWaterEntryRequest", () => {
  const id = newId();

  it("takes the client's ID, a day and an amount, unrounded", () => {
    expect(CreateWaterEntryRequest.parse({ id, localDate: "2026-11-30", amountMl: 237.5 })).toEqual(
      { id, localDate: "2026-11-30", amountMl: 237.5 },
    );
  });

  it.each([
    ["no amount", { id, localDate: "2026-11-30", amountMl: 0 }],
    ["a negative amount", { id, localDate: "2026-11-30", amountMl: -1 }],
    ["too much at once", { id, localDate: "2026-11-30", amountMl: LIMITS.waterEntryMl + 1 }],
    ["a timestamp for a day", { id, localDate: "2026-11-30T10:00:00Z", amountMl: 250 }],
    ["an ID that is not one", { id: "1", localDate: "2026-11-30", amountMl: 250 }],
    ["an owner", { id, localDate: "2026-11-30", amountMl: 250, memberId: newId() }],
  ])("refuses %s", (_, body) => {
    expect(CreateWaterEntryRequest.safeParse(body).success).toBe(false);
  });
});

describe("UpdateWaterEntryRequest", () => {
  it("names the version it read, and something to change", () => {
    expect(UpdateWaterEntryRequest.safeParse({ version: 1, amountMl: 300 }).success).toBe(true);
    expect(UpdateWaterEntryRequest.safeParse({ version: 1 }).success).toBe(false);
    expect(UpdateWaterEntryRequest.safeParse({ amountMl: 300 }).success).toBe(false);
  });
});
