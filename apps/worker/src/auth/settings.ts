/**
 * What the sign-in library needs from the deploy: the app's own address and
 * the secret it signs cookies with. Both are Worker secrets (`APP_ORIGIN`,
 * `AUTH_SECRET`), named in docs/operations.md and never committed.
 */
export type AuthSettings = {
  /** The app's origin, such as `https://app.example.com`. No path, no trailing slash. */
  readonly origin: string;
  /** The library's signing secret. At least 32 characters. */
  readonly secret: string;
};

/** The shortest secret accepted. better-auth warns below 32 characters. */
export const MIN_SECRET_LENGTH = 32;

/**
 * Reads the settings from the Worker's bindings. Returns null, and never
 * throws or prints a value, when either is missing or malformed: the sign-in
 * routes then answer 503 rather than run with a guessed address or secret.
 */
export function readAuthSettings(env: {
  APP_ORIGIN?: string | undefined;
  AUTH_SECRET?: string | undefined;
}): AuthSettings | null {
  const secret = env.AUTH_SECRET?.trim() ?? "";
  const origin = normaliseOrigin(env.APP_ORIGIN ?? "");
  if (origin === null || secret.length < MIN_SECRET_LENGTH) return null;
  return { origin, secret };
}

/** An `http:` or `https:` origin with nothing after the host and port, or null. */
function normaliseOrigin(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.pathname !== "/" || url.search !== "" || url.hash !== "") return null;
  if (url.username !== "" || url.password !== "") return null;
  // Plain http only for a local address: a deployed app is always https.
  if (url.protocol === "http:" && !isLocalHost(url.hostname)) return null;
  return url.origin;
}

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}
