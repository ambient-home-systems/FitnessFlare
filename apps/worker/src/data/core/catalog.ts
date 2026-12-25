import {
  type ContentLicense,
  type Equipment,
  type ExerciseCategory,
  type ExerciseLevel,
  type ExerciseSource,
  LIMITS,
  type MemberRole,
  type Muscle,
  newId,
  type SetRecords,
} from "@fitnessflare/schema";
import { and, eq, getTableColumns, isNull, lt, sql } from "drizzle-orm";
import { isInlineType, sniffContentType } from "../../blobs";
import type { Orm } from "./database";
import { Forbidden } from "./errors";
import { catalogExerciseImages, catalogExercises } from "./schema";
import { type SystemScope, systemBucket, systemOrm } from "./system";

// THE CATALOG WRITER (Phase 3 plan §4.1 and §4.4, decision 2; T3.5): the one
// way to write the two catalog tables and the catalog's pictures. No profile
// scope writes them (policy kind `catalog`). The job runner makes one for a
// `catalog_import` job, after checking through a system scope that the
// job's member is still the owner or an admin, and hands it to the handler
// as a tool: the handler never sees the system scope behind it, and the
// writer reaches nothing but the catalog. `pnpm check:data` lets only the
// runner call `openCatalogWriter()`.
//
// Every write is safe to repeat: rows are matched by their source and the
// source's ID, so a stage delivered twice leaves each exercise once.

/** D1's limit on the parameters bound to one statement. */
const MAX_BOUND_PARAMETERS = 100;

/** Picture types the catalog keeps: those a browser shows inline, HEIC aside (no browser but Safari shows it). */
const PICTURE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"]);

/** An exercise as a source gives it, mapped onto this project's lists. */
export type CatalogExerciseInput = {
  readonly source: ExerciseSource;
  readonly sourceId: string;
  readonly name: string;
  readonly category: ExerciseCategory;
  readonly equipment: Equipment;
  readonly level: ExerciseLevel | null;
  readonly records: SetRecords;
  readonly primaryMuscles: readonly Muscle[];
  readonly secondaryMuscles: readonly Muscle[];
  readonly instructions: readonly string[];
  readonly license: ContentLicense;
  readonly author: string | null;
  readonly sourceUrl: string | null;
};

/** A picture as a source names it, for an exercise already saved. */
export type CatalogImageInput = {
  readonly exerciseId: string;
  readonly source: ExerciseSource;
  readonly sourceId: string;
  readonly sort: number;
  readonly license: ContentLicense;
  readonly author: string | null;
  /** The picture's own address, where it is fetched from. */
  readonly sourceUrl: string;
};

/** What saving a batch of exercises did. */
export type SavedExercises = {
  /** The catalog's ID of each exercise saved, by the source's ID. */
  readonly ids: ReadonlyMap<string, string>;
  readonly added: number;
  readonly updated: number;
  readonly unchanged: number;
};

/** What storing a picture did: stored, or refused for what its bytes are. */
export type StoredPicture = "stored" | "not_image" | "too_large";

type ExerciseRow = typeof catalogExercises.$inferSelect;
type ImageRow = typeof catalogExerciseImages.$inferSelect;

/** The columns an exercise's content is compared on, as stored. */
function exerciseColumns(entry: CatalogExerciseInput) {
  return {
    name: entry.name,
    category: entry.category,
    equipment: entry.equipment,
    level: entry.level,
    records: entry.records,
    primaryMuscles: JSON.stringify(entry.primaryMuscles),
    secondaryMuscles: JSON.stringify(entry.secondaryMuscles),
    instructions: JSON.stringify(entry.instructions),
    license: entry.license,
    author: entry.author,
    sourceUrl: entry.sourceUrl,
  };
}

function sameExercise(row: ExerciseRow, columns: ReturnType<typeof exerciseColumns>): boolean {
  return (
    !row.retired &&
    (Object.keys(columns) as (keyof typeof columns)[]).every((key) => row[key] === columns[key])
  );
}

/** The given values as one JSON parameter, for `IN (SELECT value FROM json_each(?))`. */
const each = (values: readonly string[]) =>
  sql`(SELECT value FROM json_each(${JSON.stringify(values)}))`;

/** Lower-case hex. */
function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** A picture's object: nobody's, so under the table's name and the picture's ID alone. */
const objectKey = (imageId: string) => `catalog_exercise_images/${imageId}`;

let makeWriter: (db: Orm, blobs: R2Bucket) => CatalogWriter;

/**
 * Writes the exercise catalog and nothing else. Made only by
 * `openCatalogWriter()`.
 */
export class CatalogWriter {
  readonly #orm: Orm;
  readonly #bucket: R2Bucket;

  private constructor(db: Orm, blobs: R2Bucket) {
    this.#orm = db;
    this.#bucket = blobs;
  }

  static {
    makeWriter = (db, blobs) => new CatalogWriter(db, blobs);
  }

  /**
   * Saves exercises from one source, found there at `seenAt`: a new one is
   * added, one whose content changed is updated and moves to its next
   * version (and is no longer retired), and one unchanged is only marked
   * seen. Answers each one's ID and the counts.
   */
  async saveExercises(
    entries: readonly CatalogExerciseInput[],
    seenAt: string,
  ): Promise<SavedExercises> {
    if (entries.length === 0) return { ids: new Map(), added: 0, updated: 0, unchanged: 0 };
    const source = entries[0]?.source as ExerciseSource;
    if (entries.some((entry) => entry.source !== source)) {
      throw new Error("A batch of exercises comes from one source");
    }
    const sourceIds = entries.map((entry) => entry.sourceId);
    const existing = new Map(
      (await this.#exercisesOf(source, sourceIds)).map((row) => [row.sourceId, row] as const),
    );

    const now = new Date().toISOString();
    const inserts: (typeof catalogExercises.$inferInsert)[] = [];
    const statements = [];
    const unchanged: string[] = [];
    let updated = 0;
    for (const entry of entries) {
      const columns = exerciseColumns(entry);
      const row = existing.get(entry.sourceId);
      if (row === undefined) {
        inserts.push({
          id: newId(),
          source,
          sourceId: entry.sourceId,
          ...columns,
          retired: false,
          seenAt,
          version: 1,
          createdAt: now,
          updatedAt: now,
        });
      } else if (sameExercise(row, columns)) {
        unchanged.push(row.id);
      } else {
        updated++;
        statements.push(
          this.#orm
            .update(catalogExercises)
            .set({
              ...columns,
              retired: false,
              seenAt,
              version: sql`${catalogExercises.version} + 1`,
              updatedAt: now,
            })
            .where(eq(catalogExercises.id, row.id)),
        );
      }
    }
    const perInsert = Math.floor(
      MAX_BOUND_PARAMETERS / Object.keys(getTableColumns(catalogExercises)).length,
    );
    for (let at = 0; at < inserts.length; at += Math.max(1, perInsert)) {
      statements.push(
        this.#orm
          .insert(catalogExercises)
          .values(inserts.slice(at, at + Math.max(1, perInsert)))
          // Another run of the same stage added it first: that row stands.
          .onConflictDoNothing({ target: [catalogExercises.source, catalogExercises.sourceId] }),
      );
    }
    if (unchanged.length > 0) {
      statements.push(
        this.#orm
          .update(catalogExercises)
          .set({ seenAt })
          .where(sql`${catalogExercises.id} IN ${each(unchanged)}`),
      );
    }
    if (statements.length > 0) {
      // Cast: every item is a statement built above on this builder.
      await this.#orm.batch(statements as never);
    }

    const ids = new Map(
      (await this.#exercisesOf(source, sourceIds)).map((row) => [row.sourceId, row.id] as const),
    );
    return { ids, added: inserts.length, updated, unchanged: unchanged.length };
  }

  async #exercisesOf(source: ExerciseSource, sourceIds: readonly string[]): Promise<ExerciseRow[]> {
    return await this.#orm
      .select()
      .from(catalogExercises)
      .where(
        and(
          eq(catalogExercises.source, source),
          sql`${catalogExercises.sourceId} IN ${each(sourceIds)}`,
        ),
      );
  }

  /** A source's exercises still at it, by name, for matching another source's to them. */
  async names(source: ExerciseSource): Promise<{ id: string; name: string }[]> {
    return await this.#orm
      .select({ id: catalogExercises.id, name: catalogExercises.name })
      .from(catalogExercises)
      .where(and(eq(catalogExercises.source, source), eq(catalogExercises.retired, false)));
  }

  /**
   * Saves the pictures a source names, found there at `seenAt`. A new one
   * is added with nothing stored yet; one whose address changed is stored
   * again (its object is removed now); one otherwise changed keeps what is
   * stored. Answers how many were added.
   */
  async saveImages(images: readonly CatalogImageInput[], seenAt: string): Promise<number> {
    if (images.length === 0) return 0;
    const source = images[0]?.source as ExerciseSource;
    if (images.some((image) => image.source !== source)) {
      throw new Error("A batch of pictures comes from one source");
    }
    const existing = new Map(
      (
        await this.#orm
          .select()
          .from(catalogExerciseImages)
          .where(
            and(
              eq(catalogExerciseImages.source, source),
              sql`${catalogExerciseImages.sourceId} IN ${each(images.map((i) => i.sourceId))}`,
            ),
          )
      ).map((row) => [row.sourceId, row] as const),
    );

    const now = new Date().toISOString();
    const inserts: (typeof catalogExerciseImages.$inferInsert)[] = [];
    const statements = [];
    const moved: string[] = [];
    const seen: string[] = [];
    for (const image of images) {
      const row: ImageRow | undefined = existing.get(image.sourceId);
      const columns = {
        exerciseId: image.exerciseId,
        sort: image.sort,
        license: image.license,
        author: image.author,
        sourceUrl: image.sourceUrl,
      };
      if (row === undefined) {
        inserts.push({
          id: newId(),
          source,
          sourceId: image.sourceId,
          ...columns,
          contentType: null,
          bytes: null,
          sha256: null,
          width: null,
          height: null,
          seenAt,
          createdAt: now,
          updatedAt: now,
        });
      } else if (
        (Object.keys(columns) as (keyof typeof columns)[]).some((k) => row[k] !== columns[k])
      ) {
        const refetch = row.sourceUrl !== image.sourceUrl;
        if (refetch) moved.push(row.id);
        statements.push(
          this.#orm
            .update(catalogExerciseImages)
            .set({
              ...columns,
              ...(refetch ? { contentType: null, bytes: null, sha256: null } : {}),
              seenAt,
              updatedAt: now,
            })
            .where(eq(catalogExerciseImages.id, row.id)),
        );
      } else {
        seen.push(row.id);
      }
    }
    const perInsert = Math.max(
      1,
      Math.floor(MAX_BOUND_PARAMETERS / Object.keys(getTableColumns(catalogExerciseImages)).length),
    );
    for (let at = 0; at < inserts.length; at += perInsert) {
      statements.push(
        this.#orm
          .insert(catalogExerciseImages)
          .values(inserts.slice(at, at + perInsert))
          .onConflictDoNothing({
            target: [catalogExerciseImages.source, catalogExerciseImages.sourceId],
          }),
      );
    }
    if (seen.length > 0) {
      statements.push(
        this.#orm
          .update(catalogExerciseImages)
          .set({ seenAt })
          .where(sql`${catalogExerciseImages.id} IN ${each(seen)}`),
      );
    }
    if (statements.length > 0) await this.#orm.batch(statements as never);
    if (moved.length > 0) await this.#bucket.delete(moved.map(objectKey));
    return inserts.length;
  }

  /** Pictures saved and not stored yet, the oldest first. */
  async pendingImages(limit: number): Promise<{ id: string; sourceUrl: string }[]> {
    return await this.#orm
      .select({ id: catalogExerciseImages.id, sourceUrl: catalogExerciseImages.sourceUrl })
      .from(catalogExerciseImages)
      .where(isNull(catalogExerciseImages.sha256))
      .orderBy(catalogExerciseImages.id)
      .limit(limit);
  }

  /** How many pictures are saved and not stored yet. */
  async pendingImageCount(): Promise<number> {
    const [row] = await this.#orm
      .select({ count: sql<number>`count(*)` })
      .from(catalogExerciseImages)
      .where(isNull(catalogExerciseImages.sha256));
    return row?.count ?? 0;
  }

  /**
   * Stores a picture's bytes as its object, once they are found to be a
   * picture of a type the catalog keeps (by their first bytes, never by what
   * the source said) and within the size a picture may be. Anything else is
   * refused, and nothing is stored: the caller drops the picture.
   */
  async storeImage(imageId: string, bytes: Uint8Array): Promise<StoredPicture> {
    if (bytes.byteLength > LIMITS.catalogPictureBytes) return "too_large";
    const contentType = sniffContentType(bytes.subarray(0, 16));
    if (!isInlineType(contentType) || !PICTURE_TYPES.has(contentType)) return "not_image";
    const sha256 = hex(await crypto.subtle.digest("SHA-256", bytes));
    await this.#bucket.put(objectKey(imageId), bytes, {
      sha256,
      httpMetadata: { contentType },
    });
    await this.#orm
      .update(catalogExerciseImages)
      .set({ contentType, bytes: bytes.byteLength, sha256, updatedAt: new Date().toISOString() })
      .where(eq(catalogExerciseImages.id, imageId));
    return "stored";
  }

  /** Removes a picture and its object: one refused, or gone from its source. */
  async dropImage(imageId: string): Promise<void> {
    await this.#orm.delete(catalogExerciseImages).where(eq(catalogExerciseImages.id, imageId));
    await this.#bucket.delete(objectKey(imageId));
  }

  /**
   * Retires a source's exercises not found there since `seenAt`: kept,
   * since routines and workouts name them, and left out of the library.
   * Answers how many were retired now.
   */
  async retireUnseen(source: ExerciseSource, seenAt: string): Promise<number> {
    const retired = await this.#orm
      .update(catalogExercises)
      .set({
        retired: true,
        version: sql`${catalogExercises.version} + 1`,
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(catalogExercises.source, source),
          eq(catalogExercises.retired, false),
          lt(catalogExercises.seenAt, seenAt),
        ),
      )
      .returning({ id: catalogExercises.id });
    return retired.length;
  }

  /**
   * Removes a source's pictures not found there since `seenAt`, with their
   * objects: nothing but the catalog names a picture. Answers how many.
   */
  async removeUnseenImages(source: ExerciseSource, seenAt: string): Promise<number> {
    const gone = await this.#orm
      .delete(catalogExerciseImages)
      .where(
        and(eq(catalogExerciseImages.source, source), lt(catalogExerciseImages.seenAt, seenAt)),
      )
      .returning({ id: catalogExerciseImages.id });
    const keys = gone.map((row) => objectKey(row.id));
    for (let at = 0; at < keys.length; at += 1000) {
      await this.#bucket.delete(keys.slice(at, at + 1000));
    }
    return gone.length;
  }
}

/**
 * The catalog writer, for the job runner alone, and only for a member who
 * is the owner or an admin: the runner has just read the member through
 * `systemScope` and passes them here. Anyone else gets `Forbidden`.
 */
export function openCatalogWriter(
  scope: SystemScope,
  member: { readonly role: MemberRole },
): CatalogWriter {
  if (member.role !== "owner" && member.role !== "admin") {
    throw new Forbidden("Only the owner and admins bring in the exercise library");
  }
  return makeWriter(systemOrm(scope, "write"), systemBucket(scope));
}

/**
 * Removes the catalog's picture objects that no row names (the daily sweep,
 * T3.28): left when a picture was dropped and its object's delete failed.
 * A picture's row is always saved before its object is stored, and removed
 * before its object, so an object with no row is never one being stored.
 * This deletes objects only; the rows are still written by the catalog
 * writer alone. Answers how many objects went.
 */
export async function removeStrayCatalogPictures(scope: SystemScope): Promise<number> {
  const blobs = systemBucket(scope);
  const db = systemOrm(scope, "read");
  const prefix = objectKey("");
  let removed = 0;
  let cursor: string | undefined;
  do {
    const listed = await blobs.list({ prefix, cursor });
    const ids = listed.objects.map((object) => object.key.slice(prefix.length));
    if (ids.length > 0) {
      const held = new Set(
        (
          await db
            .select({ id: catalogExerciseImages.id })
            .from(catalogExerciseImages)
            .where(sql`${catalogExerciseImages.id} IN ${each(ids)}`)
        ).map((row) => row.id),
      );
      const stray = ids.filter((id) => !held.has(id)).map(objectKey);
      if (stray.length > 0) await blobs.delete(stray);
      removed += stray.length;
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor !== undefined);
  return removed;
}
