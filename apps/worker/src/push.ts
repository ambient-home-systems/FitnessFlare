// Web Push from the Worker (Phase 3 plan §8.1, T3.32): this project's own
// sender, on Web Crypto alone. A message is encrypted to the phone as RFC 8291
// says (aes128gcm, RFC 8188), and the request is signed with the install's
// VAPID key as RFC 8292 says. No data code: the job hands it a subscription
// and the words' kind, and gets back what the push service answered.

const encoder = new TextEncoder();

export function base64UrlEncode(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlDecode(text: string): Uint8Array {
  const plain = text.replace(/-/g, "+").replace(/_/g, "/");
  const padded = plain + "=".repeat((4 - (plain.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The install's VAPID key pair, as two Worker secrets hold them: base64url, raw. */
export type PushKeys = {
  /** The uncompressed P-256 point, 65 bytes: what the phone subscribes with. */
  readonly publicKey: string;
  /** The private scalar, 32 bytes. */
  readonly privateKey: string;
  /** Who sends: the app's own address (`APP_ORIGIN`), as RFC 8292's `sub`. */
  readonly subject: string;
};

/**
 * The keys from the Worker's settings, or null when either secret is missing
 * or not the right size: alerts are then off for the install, and the app
 * says so. Never throws, and never says which was wrong.
 */
export function pushKeysOf(env: {
  readonly VAPID_PUBLIC_KEY?: unknown;
  readonly VAPID_PRIVATE_KEY?: unknown;
  readonly APP_ORIGIN?: unknown;
}): PushKeys | null {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, APP_ORIGIN: origin } = env;
  if (typeof pub !== "string" || typeof priv !== "string" || typeof origin !== "string") {
    return null;
  }
  try {
    const p = base64UrlDecode(pub.trim());
    const d = base64UrlDecode(priv.trim());
    if (p.length !== 65 || p[0] !== 4 || d.length !== 32) return null;
    if (!origin.startsWith("https://") && !origin.startsWith("http://localhost")) return null;
  } catch {
    return null;
  }
  return { publicKey: pub.trim(), privateKey: priv.trim(), subject: origin };
}

/** A subscription as the server keeps it: where to send, and the phone's two keys. */
export type PushTarget = {
  readonly endpoint: string;
  readonly p256dh: string;
  readonly auth: string;
};

/** The record size written in the header: one record holds a message this short. */
const RECORD_SIZE = 4096;

/** What the encryption may be handed in a test: the sender's key pair and salt, made fresh otherwise. */
export type EncryptOptions = {
  readonly senderKeys?: CryptoKeyPair;
  readonly salt?: Uint8Array;
};

async function hkdf(
  salt: Uint8Array,
  ikm: Uint8Array,
  info: Uint8Array,
  bytes: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    key,
    bytes * 8,
  );
  return new Uint8Array(bits);
}

/**
 * The message encrypted to the phone (RFC 8291 §3.4): an ECDH secret with a
 * fresh key pair, mixed with the phone's auth secret, then one aes128gcm
 * record (RFC 8188) whose header carries the salt and the sender's public key.
 */
export async function encryptPush(
  target: Pick<PushTarget, "p256dh" | "auth">,
  plaintext: Uint8Array,
  options: EncryptOptions = {},
): Promise<Uint8Array> {
  const uaPublic = base64UrlDecode(target.p256dh);
  const authSecret = base64UrlDecode(target.auth);
  if (uaPublic.length !== 65 || authSecret.length !== 16) throw new Error("push: a bad key");
  if (plaintext.length + 1 + 16 > RECORD_SIZE) throw new Error("push: the message is too long");

  const sender =
    options.senderKeys ??
    ((await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
      "deriveBits",
    ])) as CryptoKeyPair);
  const asPublic = new Uint8Array(
    (await crypto.subtle.exportKey("raw", sender.publicKey)) as ArrayBuffer,
  );
  const phoneKey = await crypto.subtle.importKey(
    "raw",
    uaPublic,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  // Cast: the Workers types spell the standard's `public` as `$public`.
  const ecdh = { name: "ECDH", public: phoneKey } as unknown as SubtleCryptoDeriveKeyAlgorithm;
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(ecdh, sender.privateKey, 256));

  const keyInfo = concat(encoder.encode("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);
  const salt = options.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, encoder.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, encoder.encode("Content-Encoding: nonce\0"), 12);

  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // One record, the last: the message, then its delimiter (2), with no padding.
  const record = concat(plaintext, new Uint8Array([2]));
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, record),
  );

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, sealed);
}

/** How long a signature stays good: 12 hours, half the most RFC 8292 allows. */
const JWT_SECONDS = 12 * 3600;

/** The `Authorization` header for one push service (RFC 8292 §3): a JWT for its origin, and the public key. */
export async function vapidAuthorization(
  keys: PushKeys,
  endpoint: string,
  now: Date,
): Promise<string> {
  const pub = base64UrlDecode(keys.publicKey);
  const jwk: JsonWebKey = {
    kty: "EC",
    crv: "P-256",
    x: base64UrlEncode(pub.slice(1, 33)),
    y: base64UrlEncode(pub.slice(33, 65)),
    d: keys.privateKey,
  };
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = base64UrlEncode(
    encoder.encode(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(now.getTime() / 1000) + JWT_SECONDS,
        sub: keys.subject,
      }),
    ),
  );
  const unsigned = `${header}.${claims}`;
  // Web Crypto's ECDSA signature is r and s side by side, as JWS wants.
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, encoder.encode(unsigned)),
  );
  return `vapid t=${unsigned}.${base64UrlEncode(signature)}, k=${keys.publicKey}`;
}

/**
 * What the push service did with one message: `sent`; `gone`, when the
 * subscription no longer exists (404, 410), so it is deleted; `retry`, when
 * the service is busy or could not be reached; `refused`, for anything
 * else, which sending again would not change.
 */
export type PushOutcome =
  | { readonly kind: "sent" }
  | { readonly kind: "gone" }
  | { readonly kind: "retry"; readonly status: number | null }
  | { readonly kind: "refused"; readonly status: number };

/** How long the service keeps a message for a phone it cannot reach: a minute, as a late alert is no use. */
const TTL_SECONDS = 60;

/** Sends one message to one phone. */
export async function sendPush(
  fetcher: typeof fetch,
  keys: PushKeys,
  target: PushTarget,
  message: unknown,
  now: Date = new Date(),
): Promise<PushOutcome> {
  const body = await encryptPush(target, encoder.encode(JSON.stringify(message)));
  let response: Response;
  try {
    response = await fetcher(target.endpoint, {
      method: "POST",
      headers: {
        Authorization: await vapidAuthorization(keys, target.endpoint, now),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(TTL_SECONDS),
        Urgency: "high",
      },
      body,
      redirect: "manual",
    });
  } catch {
    return { kind: "retry", status: null };
  }
  // Nothing of the answer is kept or logged but its status.
  await response.body?.cancel();
  if (response.status >= 200 && response.status < 300) return { kind: "sent" };
  if (response.status === 404 || response.status === 410) return { kind: "gone" };
  if (response.status === 429 || response.status >= 500) {
    return { kind: "retry", status: response.status };
  }
  return { kind: "refused", status: response.status };
}
