import { env } from "cloudflare:workers";
import { newId } from "@fitnessflare/schema";
import { expect } from "vitest";
import {
  createAsset,
  createWaterEntry,
  deleteAsset,
  deleteWaterEntry,
  getAsset,
  getWaterEntry,
  listAssets,
  listWaterEntries,
  type Scope,
  storeAssetContent,
  updateWaterEntry,
} from "../../src/data";
import type { PolicyTable } from "../../src/data/core/policy";
import { FIXTURE_DATE } from "./cast";

// One case per table in the policy (implementation plan §4.7). A profile
// table's case says how to seed one row for the owner and how to call its
// repository's list, get, create, update and delete; the harness in
// tables.test.ts runs every actor through every operation and works out from
// the policy what should happen. A system table's case is `SYSTEM`: the
// harness checks that no profile scope can reach it at all.
//
// The type below makes a case compulsory: a table added to the policy with
// no case here does not compile, and a table added to the database with no
// policy entry fails tables.test.ts.

/** How the matrix drives one profile table. Each write must succeed when it is allowed. */
export type TableCase = {
  /** Inserts one row for the profile straight into the database, at version 1, and answers its ID. */
  seed(profileId: string, createdBy: string): Promise<string>;
  list(scope: Scope): Promise<readonly { id: string }[]>;
  get(scope: Scope, id: string): Promise<{ id: string } | null>;
  /** Creates a row with this ID. */
  create(scope: Scope, id: string): Promise<void>;
  /** Changes a row last seen at version 1. */
  update(scope: Scope, id: string): Promise<void>;
  remove(scope: Scope, id: string): Promise<void>;
};

export const SYSTEM = "system" as const;

/** The content of every asset the matrix makes: small, since R2 is not what it tests. */
const ASSET_CONTENT = new TextEncoder().encode("a matrix track");

async function sha256Of(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const CASES = {
  user: SYSTEM,
  session: SYSTEM,
  account: SYSTEM,
  verification: SYSTEM,
  passkey: SYSTEM,
  two_factor: SYSTEM,
  rate_limit: SYSTEM,
  members: SYSTEM,
  invitations: SYSTEM,
  password_resets: SYSTEM,
  family_grants: SYSTEM,
  audit_events: SYSTEM,
  idempotency_keys: SYSTEM,

  // Updating an asset is storing its content: the one change its row takes.
  assets: {
    async seed(profileId) {
      const id = newId();
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO assets (id, member_id, kind, content_type, bytes, sha256, status, version, created_at, updated_at)
         VALUES (?, ?, 'track', NULL, ?, ?, 'pending', 1, ?, ?)`,
      )
        .bind(id, profileId, ASSET_CONTENT.length, await sha256Of(ASSET_CONTENT), now, now)
        .run();
      return id;
    },
    list: (scope) => listAssets(scope),
    get: (scope, id) => getAsset(scope, id),
    async create(scope, id) {
      const result = await createAsset(scope, {
        id,
        kind: "track",
        bytes: ASSET_CONTENT.length,
        sha256: await sha256Of(ASSET_CONTENT),
      });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const body = new Response(ASSET_CONTENT).body;
      const asset = await storeAssetContent(scope, id, body, ASSET_CONTENT.length);
      expect(asset?.status).toBe("stored");
    },
    async remove(scope, id) {
      const removeObject = await deleteAsset(scope, id);
      await removeObject();
    },
  },

  water_entries: {
    async seed(profileId, createdBy) {
      const id = newId();
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO water_entries (id, member_id, local_date, amount_ml, container_id, logged_at, created_by_member_id, version, created_at, updated_at)
         VALUES (?, ?, ?, 250, NULL, ?, ?, 1, ?, ?)`,
      )
        .bind(id, profileId, FIXTURE_DATE, now, createdBy, now, now)
        .run();
      return id;
    },
    list: (scope) => listWaterEntries(scope, FIXTURE_DATE),
    get: (scope, id) => getWaterEntry(scope, id),
    async create(scope, id) {
      const result = await createWaterEntry(scope, { id, localDate: FIXTURE_DATE, amountMl: 330 });
      expect(result).toHaveProperty("created");
    },
    async update(scope, id) {
      const result = await updateWaterEntry(scope, id, 1, { amountMl: 500 });
      expect(result).toHaveProperty("updated");
    },
    remove: (scope, id) => deleteWaterEntry(scope, id),
  },
} as const satisfies Record<PolicyTable, TableCase | typeof SYSTEM>;
