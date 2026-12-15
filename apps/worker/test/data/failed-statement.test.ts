import { env } from "cloudflare:workers";
import { newId } from "@fitnessflare/schema";
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { appBindings, openProfile, type Scope } from "../../src/data";
import { moodEntries } from "../../src/data/core/schema";
import { type Cast, seedCast } from "../matrix/cast";

// T2.23: what a failed statement's error says. The Worker logs an error it
// did not foresee as it is (the API's error handler, the job runner, the
// sweep), and the log is read by whoever holds the install's account. The
// database library can put every value bound to a statement in its error
// (`paramsInErrors`); it does not unless asked, and data/core never asks.
// If an upgrade changes that, these fail before a member's entry reaches
// the log.

const NOTE = "A private note about a hard day";
const database = appBindings(env).database;
let cast: Cast;
let owner: Scope;

beforeAll(async () => {
  cast = await seedCast("failed");
  owner = await openProfile(database, cast.owner.actor, "me");
});

/** Everything an error says: its message and its causes', and what it would print. */
function saidBy(error: unknown): string {
  const parts: string[] = [];
  for (let at = error; at instanceof Error; at = at.cause) {
    parts.push(at.message, at.stack ?? "", JSON.stringify(at));
  }
  return parts.join("\n");
}

async function failure(work: () => Promise<unknown>): Promise<unknown> {
  try {
    await work();
  } catch (error) {
    return error;
  }
  throw new Error("The statement did not fail");
}

describe("a failed statement's error (T2.23)", () => {
  it("names the statement of a failed read, and none of the values bound to it", async () => {
    // A condition that calls a function the database does not have.
    const error = await failure(() =>
      owner.rows(moodEntries, sql`no_such_function(${NOTE}) = 1`).all(),
    );
    const said = saidBy(error);
    expect(said).toContain("no such function: no_such_function");
    expect(said).toContain("mood_entries");
    expect(said).not.toContain(NOTE);
    expect(said).not.toContain(cast.owner.id);
  });

  it("names the table and column of a failed batch, and none of its values", async () => {
    const error = await failure(() =>
      owner.write([
        owner.insert(moodEntries, {
          id: newId(),
          // Cast: the statement is made to fail.
          localDate: null as never,
          localTime: "08:00",
          mood: 2,
          energy: null,
          tags: JSON.stringify(["tired"]),
          note: NOTE,
        }),
      ]),
    );
    const said = saidBy(error);
    expect(said).toContain("NOT NULL constraint failed: mood_entries.local_date");
    expect(said).not.toContain(NOTE);
    expect(said).not.toContain("tired");
    expect(said).not.toContain(cast.owner.id);
  });
});
