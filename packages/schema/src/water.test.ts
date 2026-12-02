import { describe, expect, it } from "vitest";
import { newId } from "./id";
import { LIMITS } from "./primitives";
import {
  CreateWaterContainerRequest,
  CreateWaterEntryRequest,
  UpdateWaterContainerRequest,
  UpdateWaterEntryRequest,
} from "./water";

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
    ["neither an amount nor a container", { id, localDate: "2026-11-30" }],
    ["a container that is not an ID", { id, localDate: "2026-11-30", containerId: "mug" }],
  ])("refuses %s", (_, body) => {
    expect(CreateWaterEntryRequest.safeParse(body).success).toBe(false);
  });
});

describe("CreateWaterEntryRequest with a container", () => {
  it("takes a container in place of an amount, or with one", () => {
    const containerId = newId();
    expect(
      CreateWaterEntryRequest.parse({ id: newId(), localDate: "2026-11-30", containerId }),
    ).toMatchObject({ containerId });
    expect(
      CreateWaterEntryRequest.safeParse({
        id: newId(),
        localDate: "2026-11-30",
        containerId,
        amountMl: 200,
      }).success,
    ).toBe(true);
  });
});

describe("CreateWaterContainerRequest", () => {
  const base = { id: newId(), name: "Mug", volumeMl: 350, sort: 0 };

  it("counts a new container as all water", () => {
    expect(CreateWaterContainerRequest.parse(base).hydrationFactor).toBe(1);
  });

  it.each([
    ["a share of nothing", { ...base, hydrationFactor: 0 }],
    ["a share over all", { ...base, hydrationFactor: 1.01 }],
    ["no volume", { ...base, volumeMl: 0 }],
    ["a volume past one entry's cap", { ...base, volumeMl: LIMITS.waterEntryMl + 1 }],
    ["no name", { ...base, name: " " }],
  ])("refuses %s", (_, body) => {
    expect(CreateWaterContainerRequest.safeParse(body).success).toBe(false);
  });

  it("changes name, volume, share or place at the version read", () => {
    expect(
      UpdateWaterContainerRequest.safeParse({ version: 1, hydrationFactor: 0.5 }).success,
    ).toBe(true);
    expect(UpdateWaterContainerRequest.safeParse({ hydrationFactor: 0.5 }).success).toBe(false);
  });
});

describe("UpdateWaterEntryRequest", () => {
  it("names the version it read, and something to change", () => {
    expect(UpdateWaterEntryRequest.safeParse({ version: 1, amountMl: 300 }).success).toBe(true);
    expect(UpdateWaterEntryRequest.safeParse({ version: 1 }).success).toBe(false);
    expect(UpdateWaterEntryRequest.safeParse({ amountMl: 300 }).success).toBe(false);
  });
});
