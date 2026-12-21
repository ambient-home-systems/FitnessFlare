import {
  type CatalogExercise,
  type CatalogExerciseImage,
  type CatalogExerciseSummary,
  type CatalogSourceStatus,
  ContentLicense,
  Equipment,
  EXERCISE_SOURCES,
  ExerciseCategory,
  ExerciseLevel,
  ExerciseSource,
  exerciseRef,
  Muscle,
  SetRecords,
} from "@fitnessflare/schema";
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { catalogExerciseImages, catalogExercises } from "../core/schema";
import type { Scope } from "../core/scope";

// The exercise catalog, read (T3.5, Phase 3 plan §4.1 and §4.4). Every
// member reads it through their own scope's `catalog()`; nothing here
// writes, and no scope can: the import writes through the catalog writer
// (data/core/catalog.ts). The phone asks for the short form of the whole
// catalog once and searches it itself; an exercise's instructions and
// pictures are asked for one at a time.

const Muscles = z.array(Muscle);
const Steps = z.array(z.string());

/** A stored picture: its bytes are there, so it can be served. */
const stored = isNotNull(catalogExerciseImages.sha256);

/** Whether an exercise has a stored picture, for the short form. */
const hasPicture = sql<number>`EXISTS (SELECT 1 FROM ${catalogExerciseImages} WHERE ${catalogExerciseImages.exerciseId} = ${catalogExercises.id} AND ${catalogExerciseImages.sha256} IS NOT NULL)`;

const SUMMARY = {
  id: catalogExercises.id,
  name: catalogExercises.name,
  category: catalogExercises.category,
  equipment: catalogExercises.equipment,
  level: catalogExercises.level,
  records: catalogExercises.records,
  primaryMuscles: catalogExercises.primaryMuscles,
  secondaryMuscles: catalogExercises.secondaryMuscles,
  retired: catalogExercises.retired,
  hasPicture,
};

type SummaryRow = {
  id: string;
  name: string;
  category: string;
  equipment: string;
  level: string | null;
  records: string;
  primaryMuscles: string;
  secondaryMuscles: string;
  retired: boolean;
  hasPicture: number;
};

function toSummary(row: SummaryRow): CatalogExerciseSummary {
  return {
    id: row.id,
    ref: exerciseRef("catalog", row.id),
    name: row.name,
    category: ExerciseCategory.parse(row.category),
    equipment: Equipment.parse(row.equipment),
    level: row.level === null ? null : ExerciseLevel.parse(row.level),
    records: SetRecords.parse(row.records),
    primaryMuscles: Muscles.parse(JSON.parse(row.primaryMuscles)),
    secondaryMuscles: Muscles.parse(JSON.parse(row.secondaryMuscles)),
    hasPicture: Boolean(row.hasPicture),
    retired: row.retired,
  };
}

function toImage(row: typeof catalogExerciseImages.$inferSelect): CatalogExerciseImage {
  return {
    id: row.id,
    sort: row.sort,
    contentType: row.contentType ?? "application/octet-stream",
    width: row.width,
    height: row.height,
    license: ContentLicense.parse(row.license),
    author: row.author,
    sourceUrl: row.sourceUrl,
  };
}

/**
 * The whole catalog's short form, by name: retired exercises included and
 * marked, so that a routine or a workout naming one can still draw it.
 */
export async function listCatalogExercises(scope: Scope): Promise<CatalogExerciseSummary[]> {
  const rows = await scope
    .catalogFields(SUMMARY, catalogExercises)
    .orderBy(asc(catalogExercises.name), asc(catalogExercises.id));
  return rows.map(toSummary);
}

/** One catalog exercise whole, with its stored pictures in order, or null. */
export async function getCatalogExercise(
  scope: Scope,
  id: string,
): Promise<CatalogExercise | null> {
  const [found, images] = await scope.read([
    scope
      .catalogFields(
        {
          ...SUMMARY,
          source: catalogExercises.source,
          instructions: catalogExercises.instructions,
          license: catalogExercises.license,
          author: catalogExercises.author,
          sourceUrl: catalogExercises.sourceUrl,
        },
        catalogExercises,
      )
      .where(eq(catalogExercises.id, id)),
    scope
      .catalog(catalogExerciseImages)
      .where(and(eq(catalogExerciseImages.exerciseId, id), stored))
      .orderBy(asc(catalogExerciseImages.sort), asc(catalogExerciseImages.id)),
  ]);
  const row = found[0];
  if (row === undefined) return null;
  return {
    ...toSummary(row),
    source: ExerciseSource.parse(row.source),
    instructions: Steps.parse(JSON.parse(row.instructions)),
    license: ContentLicense.parse(row.license),
    author: row.author,
    sourceUrl: row.sourceUrl,
    images: images.map(toImage),
  };
}

/** A stored catalog picture, as its headers need it, or null. */
export async function getCatalogImage(
  scope: Scope,
  id: string,
): Promise<{ id: string; contentType: string; bytes: number; sha256: string } | null> {
  const [row] = await scope
    .catalog(catalogExerciseImages)
    .where(and(eq(catalogExerciseImages.id, id), stored));
  if (row === undefined || row.sha256 === null || row.bytes === null) return null;
  return {
    id: row.id,
    contentType: row.contentType ?? "application/octet-stream",
    bytes: row.bytes,
    sha256: row.sha256,
  };
}

/** A stored catalog picture's bytes, as R2 gives them, or null. */
export async function getCatalogImageContent(
  scope: Scope,
  id: string,
): Promise<R2ObjectBody | null> {
  return await scope.catalogObject(id);
}

/**
 * What each source has given the install, in the order of
 * `EXERCISE_SOURCES` (feature spec §55): a source never read has zeros.
 */
export async function catalogSources(scope: Scope): Promise<CatalogSourceStatus[]> {
  const [exercises, pictures] = await scope.read([
    scope
      .catalogFields(
        {
          source: catalogExercises.source,
          exercises: sql<number>`sum(CASE WHEN ${catalogExercises.retired} THEN 0 ELSE 1 END)`,
          retired: sql<number>`sum(CASE WHEN ${catalogExercises.retired} THEN 1 ELSE 0 END)`,
          lastImportedAt: sql<string | null>`max(${catalogExercises.seenAt})`,
        },
        catalogExercises,
      )
      .groupBy(catalogExercises.source),
    scope
      .catalogFields(
        { source: catalogExerciseImages.source, pictures: sql<number>`count(*)` },
        catalogExerciseImages,
      )
      .where(stored)
      .groupBy(catalogExerciseImages.source),
  ]);
  return EXERCISE_SOURCES.map((source) => {
    const counted = exercises.find((row) => row.source === source);
    return {
      source,
      exercises: Number(counted?.exercises ?? 0),
      retired: Number(counted?.retired ?? 0),
      pictures: Number(pictures.find((row) => row.source === source)?.pictures ?? 0),
      lastImportedAt: counted?.lastImportedAt ?? null,
    };
  });
}
