import type { WaterEntry } from "../water";
import { FIXTURE_DATE, FIXTURE_GROUP, fixtureId } from "./ids";
import { alex, robin } from "./members";

function entry(n: number, loggedAt: string, amountMl: number, createdBy = alex): WaterEntry {
  return {
    id: fixtureId(FIXTURE_GROUP.water, n),
    profileId: alex.id,
    localDate: FIXTURE_DATE,
    amountMl,
    containerId: null,
    loggedAt,
    createdByMemberId: createdBy.id,
    version: 1,
    createdAt: loggedAt,
    updatedAt: loggedAt,
  };
}

/** Alex's water on the fixture day, oldest first. Robin logged the third glass for them. */
export const alexWater: WaterEntry[] = [
  entry(1, "2026-11-02T12:05:00.000Z", 250),
  entry(2, "2026-11-02T15:30:00.000Z", 500),
  entry(3, "2026-11-02T18:45:00.000Z", 237.5, robin),
];
