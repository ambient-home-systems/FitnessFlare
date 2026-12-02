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
