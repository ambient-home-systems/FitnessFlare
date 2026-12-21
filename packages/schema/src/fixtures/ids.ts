/** When everything in the fixtures happened. */
export const FIXTURE_TIME = "2026-11-02T12:00:00.000Z";

/** The day the fixtures' entries belong to. */
export const FIXTURE_DATE = "2026-11-02";

/**
 * A fixed ID in the shape of a UUIDv7, so it passes `Id`. `group` separates
 * kinds of thing and `n` counts within one; a fixture ID never collides with
 * one `newId()` makes, whose first bytes are the time.
 */
export function fixtureId(group: number, n: number): string {
  const tail = group.toString(16).padStart(2, "0") + n.toString(16).padStart(10, "0");
  return `00000000-0000-7000-8000-${tail}`;
}

/**
 * The ID groups. A new kind of fixture takes the next number. 2 was family
 * grants, removed in T0.15; it is not used again, so no other ID moves.
 */
export const FIXTURE_GROUP = {
  member: 1,
  water: 3,
  asset: 4,
  transfer: 5,
  training: 6,
} as const;
