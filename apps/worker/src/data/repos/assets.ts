import type { Asset, AssetStatus, CreateAssetRequest } from "@fitnessflare/schema";
import { asc, eq, inArray, lte, sql } from "drizzle-orm";
import { keepHead, sniffContentType } from "../../blobs";
import { ContentMismatch } from "../core/errors";
import { assets } from "../core/schema";
import type { Scope } from "../core/scope";
import type { CreateResult } from "./water";

// Large records in R2 (implementation plan §9). A private table: only the
// owner reads or writes it. The row says whose an object is; the object's key
// is derived from the scope, so it is never stored and never chosen by a
// client. Uploading is two steps: `createAsset` makes a pending row that
// declares the size and SHA-256, then `storeAssetContent` streams the bytes to
// R2, checks them against the row, and marks it stored. Repeating either step
// does no harm.

type Row = typeof assets.$inferSelect;

function toAsset(row: Row): Asset {
  return {
    id: row.id,
    profileId: row.memberId,
    kind: row.kind,
    contentType: row.contentType,
    bytes: row.bytes,
    sha256: row.sha256,
    status: row.status as AssetStatus,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Every asset in the profile, oldest first. No route lists them yet; the matrix does. */
export async function listAssets(scope: Scope): Promise<Asset[]> {
  const rows = await scope.rows(assets).orderBy(asc(assets.createdAt), asc(assets.id));
  return rows.map(toAsset);
}

/** One asset in the profile, or null if the scope cannot see it. */
export async function getAsset(scope: Scope, id: string): Promise<Asset | null> {
  const row = await scope.rows(assets, eq(assets.id, id)).get();
  return row ? toAsset(row) : null;
}

/**
 * The first step: a pending row with the client's ID, declaring the size and
 * digest the content must match. Sending it again returns the asset already
 * made, whatever it now declares. An ID another profile's row holds answers
 * `idTaken`, and says nothing about that row.
 */
export async function createAsset(
  scope: Scope,
  input: CreateAssetRequest,
): Promise<CreateResult<Asset>> {
  scope.mustWrite(assets);
  const [inserted] = await scope.write([
    scope.insert(assets, {
      id: input.id,
      kind: input.kind,
      contentType: null,
      bytes: input.bytes,
      sha256: input.sha256,
      status: "pending",
    }),
  ]);
  const made = inserted[0];
  if (made) return { created: toAsset(made) };
  const existing = await getAsset(scope, input.id);
  return existing ? { existing } : { idTaken: true };
}

/**
 * The second step: streams `body` to R2 without holding it whole, checks it
 * against the size and digest the row declared, and marks the row stored with
 * what the bytes were found to be. `contentLength` is the request's
 * `Content-Length`, if it sent one, so a wrong size is refused before a byte
 * is read.
 *
 * Answers the asset, or null when the scope cannot see it. An asset already
 * stored is answered as it is and the body is not read: its content never
 * changes. Content that does not match throws `ContentMismatch` (422), and
 * the row stays pending for another try.
 */
export async function storeAssetContent(
  scope: Scope,
  id: string,
  body: ReadableStream<Uint8Array> | null,
  contentLength: number | null,
): Promise<Asset | null> {
  const asset = await getAsset(scope, id);
  if (asset === null || asset.status === "stored") {
    await body?.cancel();
    return asset;
  }
  if (body === null || (contentLength !== null && contentLength !== asset.bytes)) {
    await body?.cancel();
    throw new ContentMismatch();
  }

  const content = keepHead(body);
  await scope.putObject(assets, id, content.body, { bytes: asset.bytes, sha256: asset.sha256 });

  const [updated] = await scope.write([
    scope.update(assets, id, asset.version, {
      status: "stored",
      contentType: sniffContentType(content.head()),
    }),
  ]);
  const row = updated[0];
  if (row) return toAsset(row);

  // Another request got there first: it stored the same checked bytes, or
  // deleted the row, in which case the object just written goes too.
  const current = await getAsset(scope, id);
  if (current === null) await scope.removeObject(assets, id);
  return current;
}

/**
 * An asset and its content as a stream from R2, never read here. `body` is
 * null while the content is not stored yet. Null when the scope cannot see
 * the asset, or when R2 has no object for a stored one, which only a failed
 * delete half done can cause.
 */
export async function getAssetContent(
  scope: Scope,
  id: string,
  /** Whether the caller already holds this content: then the object is not read. */
  held: (asset: Asset) => boolean = () => false,
): Promise<{ asset: Asset; body: ReadableStream | null; held?: true } | null> {
  const asset = await getAsset(scope, id);
  if (asset === null) return null;
  if (asset.status !== "stored") return { asset, body: null };
  if (held(asset)) return { asset, body: null, held: true };
  const object = await scope.getObject(assets, id);
  return object === null ? null : { asset, body: object.body };
}

/**
 * Deletes an asset's row, and answers the step that deletes its object, for
 * the route to run after answering (`waitUntil`). Deleting one already gone,
 * or one the scope cannot see, changes no row; the step then removes only
 * what may be left under the key in this profile.
 */
export async function deleteAsset(scope: Scope, id: string): Promise<() => Promise<void>> {
  scope.mustWrite(assets);
  await scope.write([scope.remove(assets, id)]);
  return () => scope.removeObject(assets, id);
}

/** A pending asset older than this was never finished, and is swept (§4.3). */
export const STALE_PENDING_MS = 24 * 60 * 60 * 1000;

/** A job's files older than this are swept: what was imported, and exports (§4.3). */
export const TEMPORARY_ASSET_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The kinds of asset that belong to a job, kept only for a while: an
 * uploaded import file, its rows as the stages left them, and an export. They
 * join `ASSET_KINDS` with the tasks that make them (T2.14, T2.17); the sweep
 * already knows them.
 */
export const TEMPORARY_ASSET_KINDS = ["import", "import_work", "export", "export_work"] as const;

/** What one profile's sweep removed. */
export type AssetSweep = { stalePending: number; temporary: number; strayObjects: number };

/**
 * The daily sweep of one profile's assets (Phase 2 plan §4.3), entirely
 * through its own scope: pending rows older than a day, a job's files older
 * than seven days, each with its object, and then any object of the
 * profile's with no row. An object is written only after its row is, so one
 * with no row is never an upload in progress.
 */
export async function sweepAssets(scope: Scope, now: Date): Promise<AssetSweep> {
  scope.mustWrite(assets);
  const pendingCutoff = new Date(now.getTime() - STALE_PENDING_MS).toISOString();
  const temporaryCutoff = new Date(now.getTime() - TEMPORARY_ASSET_MS).toISOString();
  const [pending, temporary] = await scope.read([
    scope
      .rows(assets, eq(assets.status, "pending"), lte(assets.createdAt, pendingCutoff))
      .orderBy(asc(assets.id)),
    scope
      .rows(
        assets,
        inArray(assets.kind, [...TEMPORARY_ASSET_KINDS]),
        lte(assets.createdAt, temporaryCutoff),
      )
      .orderBy(asc(assets.id)),
  ]);
  const ids = [...new Set([...pending, ...temporary].map((row) => row.id))];
  for (const id of ids) {
    await scope.write([scope.remove(assets, id)]);
    await scope.removeObject(assets, id);
  }

  let strayObjects = 0;
  let cursor: string | undefined;
  do {
    const page = await scope.listObjects(assets, cursor === undefined ? {} : { cursor });
    if (page.ids.length > 0) {
      // One parameter, expanded with json_each: a page may hold a thousand IDs.
      const held = await scope
        .rows(
          assets,
          sql`${assets.id} IN (SELECT value FROM json_each(${JSON.stringify(page.ids)}))`,
        )
        .orderBy(asc(assets.id));
      const rows = new Set(held.map((row) => row.id));
      for (const id of page.ids) {
        if (rows.has(id)) continue;
        await scope.removeObject(assets, id);
        strayObjects++;
      }
    }
    cursor = page.cursor ?? undefined;
  } while (cursor !== undefined);

  return {
    stalePending: pending.length,
    temporary: temporary.filter((row) => !pending.some((p) => p.id === row.id)).length,
    strayObjects,
  };
}
