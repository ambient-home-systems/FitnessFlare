import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { isPushEndpoint, LIMITS, newId } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { appBindings } from "../../src/data";
import { type AlertMessage, type AlertTools, alertMessages, runAlert } from "../../src/jobs/alerts";
import { asJobMember, JobMessage } from "../../src/jobs/runner";
import { sweepMember } from "../../src/jobs/sweep";
import {
  base64UrlDecode,
  base64UrlEncode,
  encryptPush,
  type PushKeys,
  pushKeysOf,
  sendPush,
  vapidAuthorization,
} from "../../src/push";
import { type Cast, type MemberActorName, seedCast } from "../matrix/cast";

// Alerts on a locked phone (Phase 3 plan §8.1, T3.32): the sender's
// encryption and signature, the routes, and the queue's part, with the push
// service played by this test's own fetch.

const database = appBindings(env).database;
const KEYS = pushKeysOf(env) as PushKeys;
const encoder = new TextEncoder();

let cast: Cast;
/** What the routes sent to the queue, with each message's delay. */
const queued: { message: unknown; delaySeconds: number | undefined }[] = [];
const queue = {
  send: async (message: unknown, options?: { delaySeconds?: number }) => {
    queued.push({ message, delaySeconds: options?.delaySeconds });
  },
};

beforeAll(async () => {
  cast = await seedCast("push");
});

async function as(
  who: MemberActorName,
  method: string,
  path: string,
  body?: unknown,
  extra: Record<string, unknown> = {},
): Promise<Response> {
  const headers: Record<string, string> = { "sec-fetch-site": "same-origin" };
  if (body !== undefined) headers["content-type"] = "application/json";
  const ctx = createExecutionContext();
  const answer = await createApp().request(
    `http://localhost:8787/api/v1/profiles/me${path}`,
    { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
    {
      ...appBindings(env),
      JOBS: queue as unknown as Queue,
      AUTH_MODE: "dev",
      DEV_MEMBER_EMAIL: cast[who].email,
      ...extra,
    },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return answer;
}

/** A phone as the browser would make it: its key pair, auth secret and the subscription it sends. */
async function phone(endpoint = `https://web.push.apple.com/${newId()}`) {
  const keys = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  const raw = new Uint8Array((await crypto.subtle.exportKey("raw", keys.publicKey)) as ArrayBuffer);
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return {
    keys,
    auth,
    body: {
      endpoint,
      keys: { p256dh: base64UrlEncode(raw), auth: base64UrlEncode(auth) },
      device: "iPhone",
    },
  };
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: string | Uint8Array, bytes: number) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const infoBytes = typeof info === "string" ? encoder.encode(info) : info;
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info: infoBytes },
      key,
      bytes * 8,
    ),
  );
}

/**
 * What the phone does with a message (RFC 8291 §3.4 and RFC 8188, from the
 * receiving side): reads the header, derives the same key from its own
 * private key and the sender's public key, and opens the record.
 */
async function openOnPhone(p: Awaited<ReturnType<typeof phone>>, body: Uint8Array) {
  const salt = body.slice(0, 16);
  const recordSize = new DataView(body.buffer, body.byteOffset).getUint32(16);
  const idLength = body[20] as number;
  const asPublic = body.slice(21, 21 + idLength);
  const sealed = body.slice(21 + idLength);
  const uaPublic = base64UrlDecode(p.body.keys.p256dh);
  const senderKey = await crypto.subtle.importKey(
    "raw",
    asPublic,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const ecdh = { name: "ECDH", public: senderKey } as unknown as SubtleCryptoDeriveKeyAlgorithm;
  const secret = new Uint8Array(await crypto.subtle.deriveBits(ecdh, p.keys.privateKey, 256));
  const info = new Uint8Array([...encoder.encode("WebPush: info\0"), ...uaPublic, ...asPublic]);
  const ikm = await hkdf(p.auth, secret, info, 32);
  const cek = await hkdf(salt, ikm, "Content-Encoding: aes128gcm\0", 16);
  const nonce = await hkdf(salt, ikm, "Content-Encoding: nonce\0", 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const record = new Uint8Array(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, sealed),
  );
  return { recordSize, idLength, record };
}

/** A push service that answers `status`, keeping each request. */
function pushService(status: number | ((url: string) => number) = 201) {
  const requests: { url: string; headers: Headers; body: Uint8Array }[] = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    requests.push({
      url,
      headers: new Headers(init?.headers),
      body: new Uint8Array(init?.body as ArrayBuffer),
    });
    return new Response(null, { status: typeof status === "number" ? status : status(url) });
  }) as typeof fetch;
  return { fetcher, requests };
}

describe("the push sender", () => {
  it("encrypts a message only the phone can open, in one record ending with its delimiter", async () => {
    const p = await phone();
    const message = encoder.encode(JSON.stringify({ kind: "rest", id: newId() }));
    const body = await encryptPush(p.body.keys, message);
    const opened = await openOnPhone(p, body);
    expect(opened.recordSize).toBe(4096);
    expect(opened.idLength).toBe(65);
    expect(opened.record.at(-1)).toBe(2);
    expect(new TextDecoder().decode(opened.record.slice(0, -1))).toBe(
      new TextDecoder().decode(message),
    );
    // Another phone cannot open it.
    const other = await phone();
    await expect(openOnPhone({ ...other, body: p.body }, body)).rejects.toThrow();
  });

  it("uses a fresh key and salt for each message", async () => {
    const p = await phone();
    const a = await encryptPush(p.body.keys, encoder.encode("{}"));
    const b = await encryptPush(p.body.keys, encoder.encode("{}"));
    expect(base64UrlEncode(a.slice(0, 86))).not.toBe(base64UrlEncode(b.slice(0, 86)));
  });

  it("signs for the push service's origin with the install's key (RFC 8292)", async () => {
    const now = new Date("2026-12-28T12:00:00.000Z");
    const header = await vapidAuthorization(KEYS, "https://web.push.apple.com/abc", now);
    const [, token, key] = /^vapid t=([^,]+), k=(.+)$/.exec(header) ?? [];
    expect(key).toBe(KEYS.publicKey);
    const [head, claims, signature] = (token ?? "").split(".");
    expect(JSON.parse(new TextDecoder().decode(base64UrlDecode(head ?? "")))).toEqual({
      typ: "JWT",
      alg: "ES256",
    });
    expect(JSON.parse(new TextDecoder().decode(base64UrlDecode(claims ?? "")))).toEqual({
      aud: "https://web.push.apple.com",
      exp: Math.floor(now.getTime() / 1000) + 12 * 3600,
      sub: "https://fitnessflare.test",
    });
    const publicKey = await crypto.subtle.importKey(
      "raw",
      base64UrlDecode(KEYS.publicKey),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const good = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      publicKey,
      base64UrlDecode(signature ?? ""),
      encoder.encode(`${head}.${claims}`),
    );
    expect(good).toBe(true);
  });

  it("reads the keys only when both are there and the right size", () => {
    expect(KEYS).not.toBeNull();
    const origin = { APP_ORIGIN: "https://fitnessflare.test" };
    expect(pushKeysOf({ ...origin })).toBeNull();
    expect(pushKeysOf({ ...origin, VAPID_PUBLIC_KEY: KEYS.publicKey })).toBeNull();
    expect(
      pushKeysOf({ ...origin, VAPID_PUBLIC_KEY: KEYS.publicKey, VAPID_PRIVATE_KEY: "short" }),
    ).toBeNull();
    expect(
      pushKeysOf({ ...origin, VAPID_PUBLIC_KEY: "AAAA", VAPID_PRIVATE_KEY: KEYS.privateKey }),
    ).toBeNull();
  });

  it("says what the push service did", async () => {
    const p = await phone();
    for (const [status, kind] of [
      [201, "sent"],
      [410, "gone"],
      [404, "gone"],
      [429, "retry"],
      [503, "retry"],
      [400, "refused"],
      [413, "refused"],
    ] as const) {
      const { fetcher, requests } = pushService(status);
      const target = { endpoint: p.body.endpoint, ...p.body.keys };
      expect((await sendPush(fetcher, KEYS, target, { kind: "rest" })).kind).toBe(kind);
      const sent = requests[0];
      expect(sent?.url).toBe(p.body.endpoint);
      expect(sent?.headers.get("content-encoding")).toBe("aes128gcm");
      expect(sent?.headers.get("ttl")).toBe("60");
      expect(sent?.headers.get("authorization")).toMatch(/^vapid t=/);
    }
    const unreachable = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    const target = { endpoint: p.body.endpoint, ...p.body.keys };
    expect(await sendPush(unreachable, KEYS, target, {})).toEqual({ kind: "retry", status: null });
  });

  it("sends only to a push service's https address", () => {
    expect(isPushEndpoint("https://web.push.apple.com/abc")).toBe(true);
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(isPushEndpoint("http://web.push.apple.com/abc")).toBe(false);
    expect(isPushEndpoint("https://push.apple.com.example.com/abc")).toBe(false);
    expect(isPushEndpoint("https://evilpush.apple.com.example/abc")).toBe(false);
    expect(isPushEndpoint("https://user:pw@web.push.apple.com/abc")).toBe(false);
    expect(isPushEndpoint("https://web.push.apple.com:8443/abc")).toBe(false);
    expect(isPushEndpoint("https://localhost/abc")).toBe(false);
    expect(isPushEndpoint("not a url")).toBe(false);
  });
});

describe("a phone's subscription", () => {
  it("is saved under the phone's ID, safe to send again, and listed without its keys", async () => {
    const p = await phone();
    const id = newId();
    const made = await as("owner", "PUT", `/push-subscriptions/${id}`, p.body);
    expect(made.status).toBe(201);
    expect(await made.json()).toEqual({
      subscription: { id, device: "iPhone", createdAt: expect.any(String) },
    });
    expect((await as("owner", "PUT", `/push-subscriptions/${id}`, p.body)).status).toBe(200);
    const listed = (await (await as("owner", "GET", "/push-subscriptions")).json()) as {
      publicKey: string;
      subscriptions: { id: string }[];
    };
    expect(listed.publicKey).toBe(KEYS.publicKey);
    expect(listed.subscriptions.map((s) => s.id)).toContain(id);
    expect(JSON.stringify(listed)).not.toContain(p.body.keys.auth);
    expect(JSON.stringify(listed)).not.toContain(p.body.endpoint);
  });

  it("is one row a phone: the same endpoint under a new ID replaces the old", async () => {
    const p = await phone();
    const first = newId();
    const second = newId();
    await as("otherMember", "PUT", `/push-subscriptions/${first}`, p.body);
    await as("otherMember", "PUT", `/push-subscriptions/${second}`, p.body);
    const listed = (await (await as("otherMember", "GET", "/push-subscriptions")).json()) as {
      subscriptions: { id: string }[];
    };
    expect(listed.subscriptions.map((s) => s.id)).toEqual([second]);
    expect((await as("otherMember", "DELETE", `/push-subscriptions/${second}`)).status).toBe(204);
  });

  it("refuses an address that is not a push service's, and more phones than the cap", async () => {
    const p = await phone("https://example.com/not-a-push-service");
    expect((await as("admin", "PUT", `/push-subscriptions/${newId()}`, p.body)).status).toBe(400);
    for (let i = 0; i < LIMITS.pushSubscriptions; i++) {
      const each = await phone();
      expect((await as("admin", "PUT", `/push-subscriptions/${newId()}`, each.body)).status).toBe(
        201,
      );
    }
    const one = await phone();
    const over = await as("admin", "PUT", `/push-subscriptions/${newId()}`, one.body);
    expect(over.status).toBe(422);
  });

  it("is refused, and no key is given, on an install with no keys", async () => {
    const none = { VAPID_PUBLIC_KEY: undefined, VAPID_PRIVATE_KEY: undefined };
    const p = await phone();
    const put = await as("installOwner", "PUT", `/push-subscriptions/${newId()}`, p.body, none);
    expect(put.status).toBe(503);
    const listed = await (
      await as("installOwner", "GET", "/push-subscriptions", undefined, none)
    ).json();
    expect(listed).toEqual({ publicKey: null, subscriptions: [] });
  });
});

describe("an alert", () => {
  const inSeconds = (s: number) => new Date(Date.now() + s * 1000).toISOString();

  it("is queued to arrive at its moment once a phone takes alerts, and not before", async () => {
    // The install's owner has no phone that takes alerts.
    queued.length = 0;
    const id = newId();
    const before = await as("installOwner", "PUT", `/timer-alerts/${id}`, {
      dueAt: inSeconds(90),
      kind: "rest",
    });
    expect(before.status).toBe(200);
    expect(((await before.json()) as { queued: boolean }).queued).toBe(false);
    expect(queued).toEqual([]);

    const owner = await as("owner", "PUT", `/timer-alerts/${id}`, {
      dueAt: inSeconds(90),
      kind: "rest",
    });
    // The install owner's ID: taken, for the owner.
    expect(owner.status).toBe(409);

    const mine = newId();
    const due = inSeconds(90);
    const put = await as("owner", "PUT", `/timer-alerts/${mine}`, { dueAt: due, kind: "rest" });
    expect(await put.json()).toEqual({
      alert: { id: mine, dueAt: due, kind: "rest" },
      queued: true,
    });
    expect(queued).toHaveLength(1);
    expect(queued[0]?.message).toEqual({ alertId: mine, memberId: cast.owner.id, dueAt: due });
    expect(queued[0]?.delaySeconds).toBeGreaterThanOrEqual(89);
    expect(queued[0]?.delaySeconds).toBeLessThanOrEqual(90);
    // An alert's message is never read as a job's.
    expect(JobMessage.safeParse(queued[0]?.message).success).toBe(false);
  });

  it("is refused for a moment past or too far ahead", async () => {
    for (const dueAt of [inSeconds(-60), inSeconds(7 * 3600)]) {
      const answer = await as("owner", "PUT", `/timer-alerts/${newId()}`, { dueAt, kind: "timer" });
      expect(answer.status).toBe(422);
    }
  });

  describe("sent by the queue", () => {
    let service: ReturnType<typeof pushService>;
    let now: Date;
    const putBack: { message: AlertMessage; delaySeconds: number }[] = [];
    const tools = (): AlertTools => ({
      database,
      fetch: service.fetcher,
      push: KEYS,
      sendAlert: async (message, delaySeconds) => {
        putBack.push({ message, delaySeconds });
      },
      now: () => now,
    });
    let p: Awaited<ReturnType<typeof phone>>;

    beforeAll(async () => {
      p = await phone();
    });

    /** An alert of the other member's, with one phone, due `seconds` from now. */
    async function alertDue(seconds: number) {
      const subscription = newId();
      await as("otherMember", "PUT", `/push-subscriptions/${subscription}`, p.body);
      const id = newId();
      const dueAt = inSeconds(seconds);
      await as("otherMember", "PUT", `/timer-alerts/${id}`, { dueAt, kind: "timer" });
      return { id, dueAt, message: { alertId: id, memberId: cast.otherMember.id, dueAt } };
    }

    it("sends the alert at its moment, to the phone, saying only its kind", async () => {
      service = pushService();
      const a = await alertDue(30);
      now = new Date(Date.parse(a.dueAt) + 400);
      const run = await runAlert(a.message, tools());
      expect(run).toEqual({ kind: "sent", lateMs: 400, sent: 1, gone: 0, failed: 0 });
      const sent = service.requests[0];
      expect(sent?.url).toBe(p.body.endpoint);
      const opened = await openOnPhone(p, sent?.body ?? new Uint8Array());
      expect(JSON.parse(new TextDecoder().decode(opened.record.slice(0, -1)))).toEqual({
        kind: "timer",
        id: a.id,
      });
    });

    it("sends once when the message is delivered twice, even at once", async () => {
      service = pushService();
      const a = await alertDue(30);
      now = new Date(Date.parse(a.dueAt));
      const runs = await Promise.all([runAlert(a.message, tools()), runAlert(a.message, tools())]);
      expect(runs.map((r) => r.kind).sort()).toEqual(["not_due", "sent"]);
      expect(await runAlert(a.message, tools())).toEqual({ kind: "not_due" });
      expect(service.requests).toHaveLength(1);
    });

    it("sends nothing for an alert moved or cancelled since", async () => {
      service = pushService();
      const moved = await alertDue(30);
      await as("otherMember", "PUT", `/timer-alerts/${moved.id}`, {
        dueAt: inSeconds(60),
        kind: "timer",
      });
      const cancelled = await alertDue(30);
      expect((await as("otherMember", "DELETE", `/timer-alerts/${cancelled.id}`)).status).toBe(204);
      now = new Date(Date.parse(moved.dueAt));
      expect(await runAlert(moved.message, tools())).toEqual({ kind: "not_due" });
      expect(await runAlert(cancelled.message, tools())).toEqual({ kind: "not_due" });
      expect(service.requests).toEqual([]);
    });

    it("puts back a message that arrives early, and drops an alert found a minute late", async () => {
      service = pushService();
      putBack.length = 0;
      const a = await alertDue(30);
      now = new Date(Date.parse(a.dueAt) - 10_000);
      expect(await runAlert(a.message, tools())).toEqual({ kind: "early" });
      expect(putBack).toEqual([{ message: a.message, delaySeconds: 10 }]);
      now = new Date(Date.parse(a.dueAt) + 61_000);
      expect(await runAlert(a.message, tools())).toEqual({ kind: "too_late", lateMs: 61_000 });
      // Taken: it is not sent later either.
      now = new Date(Date.parse(a.dueAt));
      expect(await runAlert(a.message, tools())).toEqual({ kind: "not_due" });
      expect(service.requests).toEqual([]);
    });

    it("deletes a phone the push service says is gone", async () => {
      const gone = await phone("https://web.push.apple.com/gone-phone");
      const goneId = newId();
      await as("otherMember", "PUT", `/push-subscriptions/${goneId}`, gone.body);
      service = pushService((url) => (url.endsWith("gone-phone") ? 410 : 201));
      const a = await alertDue(30);
      now = new Date(Date.parse(a.dueAt));
      const run = await runAlert(a.message, tools());
      expect(run).toMatchObject({ kind: "sent", sent: 1, gone: 1 });
      const listed = (await (await as("otherMember", "GET", "/push-subscriptions")).json()) as {
        subscriptions: { id: string }[];
      };
      expect(listed.subscriptions.map((s) => s.id)).not.toContain(goneId);
    });

    it("sends nothing with no keys, or for someone who is not a member", async () => {
      service = pushService();
      const a = await alertDue(30);
      now = new Date(Date.parse(a.dueAt));
      expect(await runAlert(a.message, { ...tools(), push: null })).toEqual({ kind: "no_keys" });
      expect(await runAlert({ ...a.message, memberId: newId() }, tools())).toEqual({
        kind: "not_member",
      });
      expect(service.requests).toEqual([]);
    });

    it("is handled by the queue's batch, and a job's message is left to the runner", async () => {
      service = pushService();
      const a = await alertDue(30);
      now = new Date(Date.parse(a.dueAt));
      const acked: string[] = [];
      const message = (body: unknown) =>
        ({
          body,
          ack: () => acked.push("ack"),
          retry: () => acked.push("retry"),
        }) as unknown as Message<unknown>;
      const handle = alertMessages(tools());
      expect(await handle(message(a.message), false)).toBe(true);
      expect(acked).toEqual(["ack"]);
      expect(service.requests).toHaveLength(1);
      const job = { jobId: newId(), memberId: newId(), stage: null, cursor: null };
      expect(await handle(message(job), false)).toBe(false);
      // From the dead-letter queue: dropped, never sent late.
      const late = await alertDue(30);
      expect(await handle(message(late.message), true)).toBe(true);
      expect(service.requests).toHaveLength(1);
    });
  });

  it("past its moment by an hour is swept", async () => {
    await env.DB.prepare(
      "INSERT INTO timer_alerts (id, member_id, due_at, kind, version, created_at, updated_at) VALUES (?, ?, ?, 'rest', 1, ?, ?)",
    )
      .bind(
        newId(),
        cast.admin.id,
        new Date(Date.now() - 2 * 3600_000).toISOString(),
        new Date().toISOString(),
        new Date().toISOString(),
      )
      .run();
    const swept = await asJobMember(database, cast.admin.id, null, (scope) =>
      sweepMember(scope, new Date()),
    );
    expect(swept?.answer.staleAlerts).toBe(1);
  });
});
