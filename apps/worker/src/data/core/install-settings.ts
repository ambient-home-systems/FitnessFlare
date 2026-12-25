import { DEFAULT_MAP_CREDIT, SAVED_MAPPINGS_MAX, SavedMapping } from "@fitnessflare/schema";
import { eq } from "drizzle-orm";
import { installSettings } from "./schema";
import { type AdminScope, type SystemScope, systemOrm } from "./system";

// Install-wide settings set in the app by the owner and admins: the food
// providers' USDA key and contact address. A system table. The key is
// encrypted with AES-GCM under a key derived from AUTH_SECRET (HKDF-SHA-256),
// so a copy of the database alone does not give it away, and it is never
// sent back to a client: only whether it is set, and its last four characters.
// Changing AUTH_SECRET leaves a stored key unreadable, as it does TOTP secrets;
// the screen then asks for it again.

const USDA_KEY = "usda_api_key";
const CONTACT = "provider_contact";

/** The AES key for install secrets, derived from AUTH_SECRET. */
async function aesKey(authSecret: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(authSecret),
    "HKDF",
    false,
    ["deriveKey"],
  );
  return await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new Uint8Array(0),
      info: new TextEncoder().encode("fitnessflare install secrets v1"),
    },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function encrypt(plain: string, authSecret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await aesKey(authSecret),
    new TextEncoder().encode(plain),
  );
  return `v1.${toBase64(iv)}.${toBase64(new Uint8Array(sealed))}`;
}

/** The plain value, or null when it was sealed under another secret or is not ours. */
async function decrypt(stored: string, authSecret: string): Promise<string | null> {
  const [version, iv, sealed] = stored.split(".");
  if (version !== "v1" || !iv || !sealed) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(iv) },
      await aesKey(authSecret),
      fromBase64(sealed),
    );
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

type Rows = Map<string, typeof installSettings.$inferSelect>;

async function rows(scope: SystemScope | AdminScope): Promise<Rows> {
  const all = await systemOrm(scope, "read").select().from(installSettings);
  return new Map(all.map((row) => [row.key, row]));
}

/** The settings as the food providers use them: what the app holds, nothing when it holds none. */
export async function readProviderSettings(
  scope: SystemScope,
  authSecret: string,
): Promise<{ usdaKey: string | null; contact: string | null }> {
  const stored = await rows(scope);
  const key = stored.get(USDA_KEY);
  return {
    usdaKey: key ? await decrypt(key.value, authSecret) : null,
    contact: stored.get(CONTACT)?.value ?? null,
  };
}

export type ProviderSettingsSummary = {
  usdaKey: { state: "none" | "app" | "unreadable"; last4: string | null };
  contact: string | null;
  updatedAt: string | null;
};

/**
 * What the owner and admins are shown: never the key, only whether one is
 * saved and its last four characters.
 */
export async function providerSettingsSummary(
  scope: AdminScope,
  authSecret: string,
): Promise<ProviderSettingsSummary> {
  const stored = await rows(scope);
  const key = stored.get(USDA_KEY);
  const plain = key ? await decrypt(key.value, authSecret) : null;
  const usdaKey: ProviderSettingsSummary["usdaKey"] = key
    ? plain === null
      ? { state: "unreadable", last4: null }
      : { state: "app", last4: plain.slice(-4) }
    : { state: "none", last4: null };
  const times = [...stored.values()].map((row) => row.updatedAt).sort();
  return { usdaKey, contact: stored.get(CONTACT)?.value ?? null, updatedAt: times.at(-1) ?? null };
}

/**
 * Saves what changed, in one batch: a field left out is unchanged, null
 * removes it. A read-only credential is refused.
 */
export async function saveProviderSettings(
  scope: AdminScope,
  authSecret: string,
  change: { usdaKey?: string | null | undefined; contact?: string | null | undefined },
): Promise<void> {
  const db = systemOrm(scope, "write");
  const now = new Date().toISOString();
  const by = scope.actorMemberId;
  const set = (key: string, value: string) =>
    db
      .insert(installSettings)
      .values({ key, value, updatedByMemberId: by, updatedAt: now })
      .onConflictDoUpdate({
        target: installSettings.key,
        set: { value, updatedByMemberId: by, updatedAt: now },
      });
  const remove = (key: string) => db.delete(installSettings).where(eq(installSettings.key, key));

  const statements = [];
  if (change.usdaKey !== undefined) {
    statements.push(
      change.usdaKey === null
        ? remove(USDA_KEY)
        : set(USDA_KEY, await encrypt(change.usdaKey, authSecret)),
    );
  }
  if (change.contact !== undefined) {
    statements.push(change.contact === null ? remove(CONTACT) : set(CONTACT, change.contact));
  }
  const [first, ...rest] = statements;
  if (first) await db.batch([first, ...rest]);
}

// ---------------------------------------------------------------------------
// Saved import mappings (T2.14, Phase 2 plan §8.2): the install's, each a
// row of its own keyed `import_mapping:<id>`. Made, renamed and deleted by
// the owner or an admin; read by any member, to fill a mapping screen. A
// mapping holds header pairs and answers, never a value from a file.

const MAPPING_PREFIX = "import_mapping:";

/** The install's saved mappings, by name. One that no longer reads is left out. */
export async function listSavedMappings(scope: SystemScope | AdminScope): Promise<SavedMapping[]> {
  const stored = await rows(scope);
  const out: SavedMapping[] = [];
  for (const [key, row] of stored) {
    if (!key.startsWith(MAPPING_PREFIX)) continue;
    try {
      const parsed = SavedMapping.safeParse(JSON.parse(row.value));
      if (parsed.success) out.push(parsed.data);
    } catch {
      // Not JSON: not one of ours.
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/**
 * Saves a mapping under its ID, or replaces the one there. Refuses past
 * `SAVED_MAPPINGS_MAX`: answers false.
 */
export async function saveSavedMapping(scope: AdminScope, mapping: SavedMapping): Promise<boolean> {
  const db = systemOrm(scope, "write");
  const existing = await listSavedMappings(scope);
  if (!existing.some((m) => m.id === mapping.id) && existing.length >= SAVED_MAPPINGS_MAX) {
    return false;
  }
  const now = new Date().toISOString();
  const value = JSON.stringify(SavedMapping.parse(mapping));
  await db
    .insert(installSettings)
    .values({
      key: `${MAPPING_PREFIX}${mapping.id}`,
      value,
      updatedByMemberId: scope.actorMemberId,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: installSettings.key,
      set: { value, updatedByMemberId: scope.actorMemberId, updatedAt: now },
    });
  return true;
}

/** Deletes a saved mapping. Deleting one already gone changes nothing. */
export async function deleteSavedMapping(scope: AdminScope, id: string): Promise<void> {
  const db = systemOrm(scope, "write");
  await db.delete(installSettings).where(eq(installSettings.key, `${MAPPING_PREFIX}${id}`));
}

// ---------------------------------------------------------------------------
// The map under a track (T3.24, feature spec §66.2): "Show the map on
// activities" and the credit line, set by the owner or an admin. The file
// itself is not here: it is the bucket's, read through a scope's `mapTiles()`.

const MAP_ON = "map_on";
const MAP_CREDIT = "map_credit";

/** The map's settings: on unless turned off, and the credit the data asks for. */
export async function readMapSettings(
  scope: SystemScope | AdminScope,
): Promise<{ on: boolean; credit: string }> {
  const stored = await rows(scope);
  return {
    on: stored.get(MAP_ON)?.value !== "false",
    credit: stored.get(MAP_CREDIT)?.value ?? DEFAULT_MAP_CREDIT,
  };
}

/** Saves the switch and the credit, in one batch. A read-only credential is refused. */
export async function saveMapSettings(
  scope: AdminScope,
  change: { on: boolean; credit: string },
): Promise<void> {
  const db = systemOrm(scope, "write");
  const now = new Date().toISOString();
  const by = scope.actorMemberId;
  const set = (key: string, value: string) =>
    db
      .insert(installSettings)
      .values({ key, value, updatedByMemberId: by, updatedAt: now })
      .onConflictDoUpdate({
        target: installSettings.key,
        set: { value, updatedByMemberId: by, updatedAt: now },
      });
  await db.batch([set(MAP_ON, String(change.on)), set(MAP_CREDIT, change.credit)]);
}

// ---------------------------------------------------------------------------
// Weather (T3.27, feature spec §75.2): "Show weather on activities", set by
// the owner or an admin. Off unless turned on: with it off nothing is shown
// and nothing is asked of the weather service.

const WEATHER_ON = "weather_on";

/** Whether the install has weather on. Off unless an owner or admin turned it on. */
export async function readWeatherOn(scope: SystemScope | AdminScope): Promise<boolean> {
  const stored = await rows(scope);
  return stored.get(WEATHER_ON)?.value === "true";
}

/** Saves the install's weather switch. A read-only credential is refused. */
export async function saveWeatherOn(scope: AdminScope, on: boolean): Promise<void> {
  const db = systemOrm(scope, "write");
  const now = new Date().toISOString();
  const value = String(on);
  await db
    .insert(installSettings)
    .values({ key: WEATHER_ON, value, updatedByMemberId: scope.actorMemberId, updatedAt: now })
    .onConflictDoUpdate({
      target: installSettings.key,
      set: { value, updatedByMemberId: scope.actorMemberId, updatedAt: now },
    });
}
