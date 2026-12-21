/**
 * The storage check (T3.3), on staging only: what an iPhone keeps of the
 * installed app's IndexedDB between visits, and what it answers when asked to
 * keep it. Nothing here is a member's data; the database is its own.
 */

const DB_NAME = "fitnessflare-storage-check";
const SAMPLE_BYTES = 1024 * 1024;

export type Visit = { at: string; installed: boolean; persisted: boolean | null };

export type StorageReport = {
  installed: boolean;
  persisted: boolean | null;
  usage: number | null;
  quota: number | null;
  visits: Visit[];
  sample: "intact" | "written" | "broken";
  marker: "present" | "absent";
};

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function open(): Promise<IDBDatabase> {
  const req = indexedDB.open(DB_NAME, 1);
  req.onupgradeneeded = () => {
    req.result.createObjectStore("visits", { autoIncrement: true });
    req.result.createObjectStore("sample");
  };
  return request(req);
}

async function digest(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** A megabyte of bytes that are not all alike, standing for a workout waiting. */
function sampleBytes(): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(SAMPLE_BYTES);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 31 + (i >> 8)) & 0xff;
  return bytes;
}

export function isInstalled(): boolean {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone;
  return standalone === true || window.matchMedia("(display-mode: standalone)").matches;
}

export async function persisted(): Promise<boolean | null> {
  return navigator.storage?.persisted ? navigator.storage.persisted() : null;
}

export async function askToPersist(): Promise<boolean | null> {
  return navigator.storage?.persist ? navigator.storage.persist() : null;
}

/** Records this visit, checks the sample and the marker, and reads back every visit. */
export async function check(): Promise<StorageReport> {
  const installed = isInstalled();
  const kept = await persisted();
  const db = await open();
  try {
    const read = db.transaction(["sample"], "readonly");
    const stored = (await request(read.objectStore("sample").get("sample"))) as
      | { bytes: Uint8Array<ArrayBuffer>; sha256: string }
      | undefined;
    let sample: StorageReport["sample"];
    if (stored) {
      sample = (await digest(stored.bytes)) === stored.sha256 ? "intact" : "broken";
    } else {
      const bytes = sampleBytes();
      const sha256 = await digest(bytes);
      const tx = db.transaction(["sample"], "readwrite");
      tx.objectStore("sample").put({ bytes, sha256 }, "sample");
      await done(tx);
      sample = "written";
    }
    const tx = db.transaction(["visits"], "readwrite");
    const visit: Visit = { at: new Date().toISOString(), installed, persisted: kept };
    tx.objectStore("visits").add(visit);
    const visits = (await request(tx.objectStore("visits").getAll())) as Visit[];
    await done(tx);

    const markerKey = "fitnessflare-storage-check";
    const marker = localStorage.getItem(markerKey) ? "present" : "absent";
    if (marker === "absent") localStorage.setItem(markerKey, visit.at);

    const estimate = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
    return {
      installed,
      persisted: kept,
      usage: estimate?.usage ?? null,
      quota: estimate?.quota ?? null,
      visits,
      sample,
      marker,
    };
  } finally {
    db.close();
  }
}

let once: Promise<StorageReport> | undefined;

/** `check()` once a page load, so a visit is recorded once even if the page mounts twice. */
export function checkOnce(): Promise<StorageReport> {
  once ??= check();
  return once;
}
