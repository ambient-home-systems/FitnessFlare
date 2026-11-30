import { env, exports } from "cloudflare:workers";

let nextAddress = 1;

/**
 * A browser for the Worker's own fetch: it keeps cookies between requests and
 * sends what a page on the app's origin sends. Each one has its own client
 * address, so the library's rate limits (kept per address) do not carry over
 * from one test to the next.
 */
export class Browser {
  readonly cookies = new Map<string, string>();
  readonly address = `192.0.2.${nextAddress++}`;

  constructor(readonly origin: string = env.APP_ORIGIN) {}

  async get(path: string): Promise<Response> {
    return this.send(path, { method: "GET" });
  }

  /** A request to the app's own API, `/api/v1` plus `path`, as the web app sends it. */
  async api(method: string, path: string, body?: unknown): Promise<Response> {
    return this.fetch(`/api/v1${path}`, {
      method,
      ...(body === undefined
        ? {}
        : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
  }

  async post(path: string, body: unknown = {}): Promise<Response> {
    return this.send(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  /** A request to the sign-in library, `/api/v1/auth` plus `path`. */
  async send(path: string, init: RequestInit): Promise<Response> {
    return this.fetch(`/api/v1/auth${path}`, init);
  }

  async fetch(path: string, init: RequestInit): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("origin", this.origin);
    // What a browser says about a request a page makes to its own origin.
    if (!headers.has("sec-fetch-site")) {
      headers.set("sec-fetch-site", this.origin === env.APP_ORIGIN ? "same-origin" : "cross-site");
    }
    headers.set("cf-connecting-ip", this.address);
    if (this.cookies.size > 0) {
      headers.set(
        "cookie",
        [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "),
      );
    }
    const response = await exports.default.fetch(
      new Request(`${env.APP_ORIGIN}${path}`, { ...init, headers }),
    );
    for (const line of response.headers.getSetCookie()) {
      const [pair = "", ...attributes] = line.split(";");
      const at = pair.indexOf("=");
      const name = pair.slice(0, at).trim();
      const value = pair.slice(at + 1).trim();
      const expired = attributes.some((a) => /^\s*max-age=0\s*$/i.test(a));
      if (expired || value === "") this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return response;
  }

  /** The session as the library reads it from this browser's cookies. */
  async session(): Promise<{ user: { email: string; twoFactorEnabled?: boolean } } | null> {
    const response = await this.get("/get-session");
    return response.json();
  }
}
