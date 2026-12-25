import { QueryClient } from "@tanstack/react-query";
import {
  persistQueryClientRestore,
  persistQueryClientSave,
} from "@tanstack/react-query-persist-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./client";
import { databaseOpener } from "./idb";
import {
  CACHE_VERSION,
  createPersister,
  dropOldCopy,
  indexedDbCacheStore,
  keptKey,
  MAX_AGE_MS,
  persistOptions,
  STORAGE_KEY,
  storageCacheStore,
} from "./persist";
import { keys } from "./queries";
import { markSignedIn, markSignedOut } from "./session";

afterEach(() => markSignedIn());

const ID = "0190a000-0000-7000-8000-000000000001";
const OTHER = "0190a000-0000-7000-8000-000000000002";

/** A phone's storage, in memory. */
function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (i) => [...items.keys()][i] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

function filled(): QueryClient {
  const client = new QueryClient();
  client.setQueryData(keys.me, { member: { id: ID } });
  client.setQueryData(keys.day(ID, "2026-12-01"), { date: "2026-12-01" });
  client.setQueryData(keys.settings(ID), { version: 1 });
  client.setQueryData(keys.foodSearch(ID, "oats"), { foods: [] });
  client.setQueryData(keys.providerSearch(ID, "usda", "oats"), { foods: [] });
  client.setQueryData(keys.install, { empty: false });
  client.setQueryData(keys.invitation("token"), null);
  return client;
}

describe("what is kept on the phone", () => {
  it("keeps the member's own data and who is signed in", () => {
    expect(keptKey(keys.me)).toBe(true);
    expect(keptKey(keys.day(ID, "2026-12-01"))).toBe(true);
    expect(keptKey(keys.settings(ID))).toBe(true);
    expect(keptKey(keys.usualGoal(ID, "2026-12-01"))).toBe(true);
  });

  it("never keeps a search, what was asked before sign-in, or an unknown key", () => {
    expect(keptKey(keys.foodSearch(ID, "oats"))).toBe(false);
    expect(keptKey(keys.providerSearch(ID, "usda", "oats"))).toBe(false);
    expect(keptKey(keys.install)).toBe(false);
    expect(keptKey(keys.invitation("token"))).toBe(false);
    expect(keptKey(keys.passkeys(ID))).toBe(false);
    expect(keptKey([ID, "somethingNew"])).toBe(false);
  });

  it("never keeps a progress photo, or T2.19's histories (feature spec §28)", async () => {
    expect(keptKey(keys.photos(ID))).toBe(false);
    expect(keptKey(keys.checkInList(ID, "fasts", "1900-01-01", "2026-12-01"))).toBe(false);
    const storage = memoryStorage();
    const options = persistOptions(createPersister(storageCacheStore(storage), 0), CACHE_VERSION);
    const client = filled();
    client.setQueryData(keys.photos(ID), {
      photos: [{ id: "photo-in-memory", assetId: "asset-in-memory" }],
    });
    // A day of Check-in names the poses only, never a photo's ID or address.
    client.setQueryData(keys.checkIn(ID, "2026-12-01"), { photos: ["front"] });
    await persistQueryClientSave({ queryClient: client, ...options });
    const saved = storage.getItem(STORAGE_KEY) ?? "";
    expect(saved).toContain("front");
    expect(saved).not.toContain("photo-in-memory");
    expect(saved).not.toContain("asset-in-memory");
    expect(saved).not.toContain("progress-photos");
  });

  it("saves and reads back only what is kept", async () => {
    const storage = memoryStorage();
    const persister = createPersister(storageCacheStore(storage), 0);
    const options = persistOptions(persister, CACHE_VERSION);
    await persistQueryClientSave({ queryClient: filled(), ...options });
    expect(storage.getItem(STORAGE_KEY)).not.toContain("oats");

    const back = new QueryClient();
    await persistQueryClientRestore({ queryClient: back, ...options });
    expect(back.getQueryData(keys.day(ID, "2026-12-01"))).toEqual({ date: "2026-12-01" });
    expect(back.getQueryData(keys.me)).toEqual({ member: { id: ID } });
    expect(back.getQueryData(keys.foodSearch(ID, "oats"))).toBeUndefined();
    expect(back.getQueryData(keys.install)).toBeUndefined();
  });

  it("saves nothing, and removes the copy, once a request has found the session ended", async () => {
    const storage = memoryStorage();
    const options = persistOptions(createPersister(storageCacheStore(storage), 0), CACHE_VERSION);
    await persistQueryClientSave({ queryClient: filled(), ...options });
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();

    markSignedOut();
    await persistQueryClientSave({ queryClient: filled(), ...options });
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("saves nothing again after the session ended, whatever answers next (T1.23)", async () => {
    const storage = memoryStorage();
    const options = persistOptions(createPersister(storageCacheStore(storage), 0), CACHE_VERSION);
    markSignedOut();
    // The sign-in screen asks /install, which needs no session.
    vi.stubGlobal("fetch", async () => Response.json({ empty: false }));
    await api("/install");
    await persistQueryClientSave({ queryClient: filled(), ...options });
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    vi.unstubAllGlobals();
  });

  it("saves only the answers of the member /me names (T1.23)", async () => {
    const storage = memoryStorage();
    const options = persistOptions(createPersister(storageCacheStore(storage), 0), CACHE_VERSION);
    const client = filled();
    // Another tab signed someone else in: /me names them, and the earlier member's day is still in memory.
    client.setQueryData(keys.me, { member: { id: OTHER } });
    client.setQueryData(keys.day(OTHER, "2026-12-02"), { date: "2026-12-02" });
    await persistQueryClientSave({ queryClient: client, ...options });
    const saved = storage.getItem(STORAGE_KEY) ?? "";
    expect(saved).toContain("2026-12-02");
    expect(saved).not.toContain(ID);
    expect(saved).not.toContain("2026-12-01");

    // With no /me, nothing is saved at all.
    const nobody = filled();
    nobody.removeQueries({ queryKey: keys.me });
    await persistQueryClientSave({ queryClient: nobody, ...options });
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("writes at most once a second, and at once when the page is hidden", async () => {
    const storage = memoryStorage();
    const persister = createPersister(storageCacheStore(storage), 60_000);
    const options = persistOptions(persister, CACHE_VERSION);
    await persistQueryClientSave({ queryClient: filled(), ...options });
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    await persister.flush();
    expect(storage.getItem(STORAGE_KEY)).toContain("2026-12-01");
  });

  it("removes the copy at once when the member signs out, without waiting its second (T3.30)", async () => {
    const storage = memoryStorage();
    const persister = createPersister(storageCacheStore(storage), 60_000);
    const options = persistOptions(persister, CACHE_VERSION);
    const client = filled();
    await persistQueryClientSave({ queryClient: client, ...options });
    await persister.flush();
    expect(storage.getItem(STORAGE_KEY)).toContain("2026-12-01");

    // Signing out clears the cache: nothing is left to keep, and no /me.
    client.clear();
    await persistQueryClientSave({ queryClient: client, ...options });
    expect(storage.getItem(STORAGE_KEY)).toBeNull();

    // A session a request found ended, with the answers still in memory: at once too.
    const ended = filled();
    await persistQueryClientSave({ queryClient: ended, ...options });
    await persister.flush();
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
    markSignedOut();
    await persistQueryClientSave({ queryClient: ended, ...options });
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("drops a copy older than a week, or saved in another shape", async () => {
    const storage = memoryStorage();
    const persister = createPersister(storageCacheStore(storage), 0);
    await persistQueryClientSave({ queryClient: filled(), ...persistOptions(persister, "0") });
    const other = new QueryClient();
    await persistQueryClientRestore({
      queryClient: other,
      ...persistOptions(persister, CACHE_VERSION),
    });
    expect(other.getQueryData(keys.me)).toBeUndefined();

    await persistQueryClientSave({
      queryClient: filled(),
      ...persistOptions(persister, CACHE_VERSION),
    });
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}") as { timestamp: number };
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...saved, timestamp: Date.now() - MAX_AGE_MS - 1 }),
    );
    const old = new QueryClient();
    await persistQueryClientRestore({
      queryClient: old,
      ...persistOptions(persister, CACHE_VERSION),
    });
    expect(old.getQueryData(keys.me)).toBeUndefined();
  });
});

describe("the copy in IndexedDB (T3.8)", () => {
  it("is written to and read back from the phone's database", async () => {
    const { IDBFactory } = await import("fake-indexeddb");
    const open = databaseOpener(new IDBFactory());
    const persister = createPersister(indexedDbCacheStore(open), 0);
    const options = persistOptions(persister, CACHE_VERSION);
    await persistQueryClientSave({ queryClient: filled(), ...options });
    const text = await indexedDbCacheStore(open).read();
    expect(text).toContain("2026-12-01");
    expect(text).not.toContain("oats");

    const back = new QueryClient();
    await persistQueryClientRestore({ queryClient: back, ...options });
    expect(back.getQueryData(keys.day(ID, "2026-12-01"))).toEqual({ date: "2026-12-01" });

    await persister.removeClient();
    expect(await indexedDbCacheStore(open).read()).toBeNull();
  });

  it("keeps Training's answers, under the member's ID, and still only the member's", async () => {
    for (const key of [
      keys.catalog(ID),
      keys.exercises(ID),
      keys.exerciseSettings(ID),
      keys.routines(ID),
      keys.trainingPlans(ID),
      keys.workouts(ID, "2026-12-15", "2026-12-21"),
      keys.lastSets(ID, "catalog:a,own:b"),
    ]) {
      expect(keptKey(key)).toBe(true);
    }
    const storage = memoryStorage();
    const options = persistOptions(createPersister(storageCacheStore(storage), 0), CACHE_VERSION);
    const client = filled();
    client.setQueryData(keys.routines(ID), { routines: [{ name: "Alex's legs" }] });
    client.setQueryData(keys.routines(OTHER), { routines: [{ name: "Robin's arms" }] });
    await persistQueryClientSave({ queryClient: client, ...options });
    const saved = storage.getItem(STORAGE_KEY) ?? "";
    expect(saved).toContain("Alex's legs");
    expect(saved).not.toContain("Robin's arms");
  });

  it("leaves out the oldest answers when the phone's storage is full, and keeps the rest", async () => {
    let room = 0;
    const texts: string[] = [];
    const store = {
      read: async () => texts.at(-1) ?? null,
      write: async (text: string) => {
        if (text.length > room) throw new DOMException("Full", "QuotaExceededError");
        texts.push(text);
      },
      remove: async () => void texts.push(""),
    };
    const options = persistOptions(createPersister(store, 0), CACHE_VERSION);
    const client = filled();
    await persistQueryClientSave({ queryClient: client, ...options });
    // Nothing fits: no copy at all, rather than a stale one.
    expect(texts.at(-1)).toBe("");
    room = 100_000;
    await persistQueryClientSave({ queryClient: client, ...options });
    expect(texts.at(-1)).toContain("2026-12-01");
  });

  it("drops the copy an earlier release left in localStorage, unread", () => {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ old: "copy" }));
    storage.setItem("fitnessflare:theme", "dark");
    dropOldCopy(storage);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    // Nothing else of the app's is touched.
    expect(storage.getItem("fitnessflare:theme")).toBe("dark");
    // With no storage at all, nothing fails.
    expect(() => dropOldCopy(null)).not.toThrow();
  });
});
