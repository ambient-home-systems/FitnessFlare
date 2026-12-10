import {
  DEFAULT_SETTINGS,
  isAhead,
  type Profile,
  type PutProfileRequest,
  Settings,
  type WeightEntry,
} from "@fitnessflare/schema";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { memberSettings, profiles, weightEntries } from "../core/schema";
import type { Scope } from "../core/scope";
import type { CreateResult, UpdateResult } from "./water";

// The member's profile, settings and body weight (implementation plan §6.2;
// T1.7). Every function takes a scope and reaches rows only through its
// helpers.

type ProfileRow = typeof profiles.$inferSelect;

function toProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    effectiveFrom: row.effectiveFrom,
    birthDate: row.birthDate,
    sex: row.sex === "female" || row.sex === "male" ? row.sex : null,
    heightCm: row.heightCm,
    goalWeightKg: row.goalWeightKg,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The profile in force on a day: the latest saved on or before it. Null before any. */
export async function profileOn(scope: Scope, localDate: string): Promise<Profile | null> {
  const row = await scope
    .rows(profiles, lte(profiles.effectiveFrom, localDate))
    .orderBy(desc(profiles.effectiveFrom), desc(profiles.updatedAt))
    .get();
  return row ? toProfile(row) : null;
}

/** Every profile row, oldest first: for the matrix and for history. */
export async function listProfiles(scope: Scope): Promise<Profile[]> {
  const rows = await scope.rows(profiles).orderBy(asc(profiles.effectiveFrom));
  return rows.map(toProfile);
}

export async function getProfile(scope: Scope, id: string): Promise<Profile | null> {
  const row = await scope.rows(profiles, eq(profiles.id, id)).get();
  return row ? toProfile(row) : null;
}

/**
 * Saves the profile from a day (feature spec §13.1: a change applies from
 * today; earlier days keep theirs). With a version it changes that row,
 * which must be the one starting on `effectiveFrom`; without, it makes a new
 * row with the client's ID, or answers the one already made with it.
 */
export async function putProfile(
  scope: Scope,
  input: PutProfileRequest,
): Promise<CreateResult<Profile> | UpdateResult<Profile>> {
  scope.mustWrite(profiles);
  const values = {
    effectiveFrom: input.effectiveFrom,
    birthDate: input.birthDate,
    sex: input.sex,
    heightCm: input.heightCm,
    goalWeightKg: input.goalWeightKg,
  };
  if (input.version !== undefined) {
    const [updated] = await scope.write([scope.update(profiles, input.id, input.version, values)]);
    const row = updated[0];
    if (row) return { updated: toProfile(row) };
    const current = await getProfile(scope, input.id);
    return current ? { stale: current } : null;
  }
  const [inserted] = await scope.write([scope.insert(profiles, { id: input.id, ...values })]);
  const made = inserted[0];
  if (made) return { created: toProfile(made) };
  const existing = await getProfile(scope, input.id);
  return existing ? { existing } : { idTaken: true };
}

export async function deleteProfile(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(profiles);
  await scope.write([scope.remove(profiles, id)]);
}

// Settings

type SettingsRow = typeof memberSettings.$inferSelect;

/** A row's settings, checked against the shared schema on the way out as well as in. */
function parseSettings(row: SettingsRow): Settings {
  const parsed = Settings.safeParse(JSON.parse(row.settings));
  if (!parsed.success) {
    throw new Error(`Stored settings ${row.id} do not fit the schema`);
  }
  return parsed.data;
}

export type StoredSettings = { id: string; settings: Settings; version: number };

/** The member's settings: the latest row, or a new member's (US units) at version 0. */
export async function getSettings(scope: Scope): Promise<StoredSettings> {
  const row = await scope
    .rows(memberSettings)
    .orderBy(desc(memberSettings.createdAt), desc(memberSettings.id))
    .get();
  return row
    ? { id: row.id, settings: parseSettings(row), version: row.version }
    : { id: "", settings: DEFAULT_SETTINGS, version: 0 };
}

/** Every settings row: for the matrix. */
export async function listSettingsRows(scope: Scope): Promise<{ id: string }[]> {
  return await scope.rows(memberSettings);
}

export async function getSettingsRow(scope: Scope, id: string): Promise<StoredSettings | null> {
  const row = await scope.rows(memberSettings, eq(memberSettings.id, id)).get();
  return row ? { id: row.id, settings: parseSettings(row), version: row.version } : null;
}

/** Makes a settings row with the client's ID, checked against the shared schema. */
export async function insertSettings(
  scope: Scope,
  id: string,
  settings: Settings,
): Promise<StoredSettings | null> {
  const json = JSON.stringify(Settings.parse(settings));
  const [inserted] = await scope.write([scope.insert(memberSettings, { id, settings: json })]);
  const row = inserted[0];
  return row ? { id: row.id, settings: parseSettings(row), version: row.version } : null;
}

/** Changes a settings row if still at the version read. */
export async function updateSettingsRow(
  scope: Scope,
  id: string,
  version: number,
  settings: Settings,
): Promise<StoredSettings | null> {
  scope.mustWrite(memberSettings);
  const json = JSON.stringify(Settings.parse(settings));
  const [updated] = await scope.write([
    scope.update(memberSettings, id, version, { settings: json }),
  ]);
  const row = updated[0];
  return row ? { id: row.id, settings: parseSettings(row), version: row.version } : null;
}

/**
 * Saves the settings (feature spec §13.2). Version 0 makes the first row
 * with `newId`; any other changes the latest row if still at that version.
 * Answers the settings as saved, or the current ones when the version is
 * stale.
 */
export async function putSettings(
  scope: Scope,
  version: number,
  settings: Settings,
  newId: string,
): Promise<{ saved: StoredSettings } | { stale: StoredSettings }> {
  scope.mustWrite(memberSettings);
  const current = await getSettings(scope);
  if (version !== current.version) return { stale: current };
  const saved =
    version === 0
      ? await insertSettings(scope, newId, settings)
      : await updateSettingsRow(scope, current.id, version, settings);
  return saved ? { saved } : { stale: await getSettings(scope) };
}

export async function deleteSettingsRow(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(memberSettings);
  await scope.write([scope.remove(memberSettings, id)]);
}

// Weight

type WeightRow = typeof weightEntries.$inferSelect;

function toWeight(row: WeightRow): WeightEntry {
  return {
    id: row.id,
    localDate: row.localDate,
    weightKg: row.weightKg,
    loggedAt: row.loggedAt,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Weights between two days, both included, newest first. */
export async function listWeightEntries(
  scope: Scope,
  from: string,
  to: string,
): Promise<WeightEntry[]> {
  const rows = await scope
    .rows(weightEntries, and(gte(weightEntries.localDate, from), lte(weightEntries.localDate, to)))
    .orderBy(desc(weightEntries.localDate));
  return rows.map(toWeight);
}

export async function getWeightEntry(scope: Scope, id: string): Promise<WeightEntry | null> {
  const row = await scope.rows(weightEntries, eq(weightEntries.id, id)).get();
  return row ? toWeight(row) : null;
}

/** The latest weight on or before a day: what the energy target for that day uses. */
export async function weightOn(scope: Scope, localDate: string): Promise<WeightEntry | null> {
  const row = await scope
    .rows(weightEntries, lte(weightEntries.localDate, localDate))
    .orderBy(desc(weightEntries.localDate))
    .get();
  return row ? toWeight(row) : null;
}

/**
 * Saves a day's weight (feature spec §10.5): one per day, so a day that has
 * one has it replaced, keeping its ID. Sending the same ID again answers the
 * entry already made.
 */
export async function saveWeightEntry(
  scope: Scope,
  input: { id: string; localDate: string; weightKg: number },
): Promise<CreateResult<WeightEntry> | { ahead: true }> {
  scope.mustWrite(weightEntries);
  // Nothing in Check-in is logged ahead (feature spec §18.2, T2.5).
  if (isAhead(input.localDate, new Date())) return { ahead: true };
  const loggedAt = new Date().toISOString();
  const [inserted] = await scope.write([
    scope.insert(
      weightEntries,
      { id: input.id, localDate: input.localDate, weightKg: input.weightKg, loggedAt },
      { onConflict: "any" },
    ),
  ]);
  const made = inserted[0];
  if (made) return { created: toWeight(made) };

  const same = await getWeightEntry(scope, input.id);
  if (same) return { existing: same };
  const day = await scope.rows(weightEntries, eq(weightEntries.localDate, input.localDate)).get();
  if (!day) return { idTaken: true };
  // The day has a weight already: replace it, at the version just read.
  const [updated] = await scope.write([
    scope.update(weightEntries, day.id, day.version, { weightKg: input.weightKg, loggedAt }),
  ]);
  const row = updated[0];
  return row ? { created: toWeight(row) } : { existing: toWeight(day) };
}

export async function updateWeightEntry(
  scope: Scope,
  id: string,
  version: number,
  weightKg: number,
): Promise<UpdateResult<WeightEntry>> {
  scope.mustWrite(weightEntries);
  const [updated] = await scope.write([scope.update(weightEntries, id, version, { weightKg })]);
  const row = updated[0];
  if (row) return { updated: toWeight(row) };
  const current = await getWeightEntry(scope, id);
  return current ? { stale: current } : null;
}

export async function deleteWeightEntry(scope: Scope, id: string): Promise<void> {
  scope.mustWrite(weightEntries);
  await scope.write([scope.remove(weightEntries, id)]);
}
