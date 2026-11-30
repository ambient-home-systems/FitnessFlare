# Sign-in probe, 30 Nov 2026

A scratch check made while planning, to find out whether better-auth runs on D1 inside the Workers runtime before the implementation plan relied on it. It is not the Phase 0 spike (T0.6); it is where T0.6 starts from. The files below are the whole probe, kept here so that T0.6 does not begin from nothing. They were run outside this repository and are not part of the app.

## What ran

- better-auth 1.7.29 with `@better-auth/passkey` and `@better-auth/api-key` at the same version, Hono 4.13, Wrangler 4.169, Vitest 5.1 with `@cloudflare/vitest-plugin` 1.10, Node 22.
- The D1 binding was passed straight to the library (`database: env.DB`), which uses its built-in D1 dialect. **The plan uses the Drizzle adapter instead, which the probe did not exercise.**
- The library's own `getMigrations()` created its tables. The plan generates a Drizzle schema with `npx auth@latest generate --adapter drizzle --dialect sqlite` and migrates it like every other table.

## What it showed

| Check | Result |
| --- | --- |
| Tables created on D1 | `user`, `session`, `account`, `verification`, `passkey`, `twoFactor`, `apikey` |
| Email and password sign-up | 200; about 280 ms, most of it the password hash |
| Email and password sign-in | 200; about 100 ms |
| Reading the session from the cookie | The signed-in user |
| Creating an API key, then verifying it | 200; `valid: true` |
| Passkey registration options | 200, with a challenge |
| Enabling TOTP | 200, with an `otpauth://` address and backup codes |
| Passkey registered in headless Chromium with a virtual authenticator, session ended, signed in with the passkey | All three steps succeeded against `wrangler dev` |

Times are wall time in local workerd on the planning machine, not CPU time on Cloudflare. They are enough to say that the default password hash does not fit the Free plan's 10 ms of CPU.

## What it did not show

- The Drizzle adapter path.
- A deployed address, where the passkey's relying-party ID is a real host.
- A real phone's passkey.
- The second step of a TOTP sign-in.
- The OAuth provider that Phase 6's MCP server needs.

## The files

`src/auth.ts`

```ts
import { betterAuth } from "better-auth";
import { twoFactor } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { apiKey } from "@better-auth/api-key";

export function createAuth(env: { DB: D1Database }) {
  return betterAuth({
    baseURL: "http://localhost:8787",
    secret: "not-a-real-secret-for-the-local-probe-only",
    database: env.DB,
    emailAndPassword: { enabled: true },
    plugins: [
      passkey({ rpID: "localhost", rpName: "Probe" }),
      twoFactor({ issuer: "Probe" }),
      apiKey(),
    ],
  });
}
```

`src/index.ts`

```ts
import { Hono } from "hono";
import { getMigrations } from "better-auth/db/migration";
import { createAuth } from "./auth";
const app = new Hono<{ Bindings: { DB: D1Database } }>();
app.all("/api/auth/*", (c) => createAuth(c.env).handler(c.req.raw));
app.get("/migrate", async (c) => { const m = await getMigrations(createAuth(c.env).options); await m.runMigrations(); return c.text("ok"); });
app.get("/me", async (c) => c.json(await createAuth(c.env).api.getSession({ headers: c.req.raw.headers })));
export default app;
```

`wrangler.jsonc`

```jsonc
{ "name": "authprobe", "main": "src/index.ts", "compatibility_date": "2026-11-22", "compatibility_flags": ["nodejs_compat"],
  "assets": { "directory": "public", "run_worker_first": ["/api/*", "/me", "/migrate"] },
  "d1_databases": [{ "binding": "DB", "database_name": "authprobe", "database_id": "local" }] }
```

`vitest.config.ts`

```ts
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } })],
  test: { include: ["test/**/*.test.ts"], testTimeout: 60000 },
});
```

`test/probe.test.ts`

```ts
import { env, exports } from "cloudflare:workers";
import { getMigrations } from "better-auth/db/migration";
import { beforeAll, expect, it } from "vitest";
import { createAuth } from "../src/auth";

const E = env as unknown as { DB: D1Database };
const call = (path: string, init?: RequestInit) =>
  (exports as any).default.fetch(new Request(`http://localhost:8787${path}`, init));
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  call(path, { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:8787", ...headers }, body: JSON.stringify(body) });

let cookie = "";
beforeAll(async () => {
  const auth = createAuth(E);
  const m = await getMigrations(auth.options);
  console.log("tables to create:", m.toBeCreated.map((t: any) => t.table));
  const sql = await m.compileMigrations();
  console.log("SQL length", sql.length);
  console.log(sql.slice(0, 1500));
  await m.runMigrations();
  const t = await E.DB.prepare("select name from sqlite_master where type='table' order by name").all();
  console.log("tables now:", t.results.map((r: any) => r.name));
});

it("signs up, signs in and reads the session", async () => {
  let t0 = Date.now();
  const up = await post("/api/auth/sign-up/email", { email: "a@example.com", password: "correct horse battery", name: "A" });
  console.log("sign-up", up.status, Date.now() - t0, "ms", (await up.text()).slice(0, 200));
  expect(up.status).toBe(200);
  t0 = Date.now();
  const inn = await post("/api/auth/sign-in/email", { email: "a@example.com", password: "correct horse battery" });
  console.log("sign-in", inn.status, Date.now() - t0, "ms");
  expect(inn.status).toBe(200);
  cookie = (inn.headers.getSetCookie?.() ?? []).map((c: string) => c.split(";")[0]).join("; ");
  const me = await call("/me", { headers: { cookie } });
  const body: any = await me.json();
  console.log("me", JSON.stringify(body).slice(0, 300));
  expect(body.user.email).toBe("a@example.com");
});

it("creates and verifies an API key", async () => {
  const r = await post("/api/auth/api-key/create", { name: "probe" }, { cookie });
  const body: any = await r.json();
  console.log("api-key create", r.status, Object.keys(body));
  expect(r.status).toBe(200);
  const auth = createAuth(E);
  const v: any = await auth.api.verifyApiKey({ body: { key: body.key } });
  console.log("verify", JSON.stringify(v).slice(0, 300));
  expect(v.valid).toBe(true);
});

it("gives passkey registration options", async () => {
  const r = await call("/api/auth/passkey/generate-register-options", { headers: { cookie } });
  const text = await r.text();
  console.log("passkey options", r.status, text.slice(0, 300));
  expect(r.status).toBe(200);
});

it("enables TOTP", async () => {
  const r = await post("/api/auth/two-factor/enable", { password: "correct horse battery" }, { cookie });
  const text = await r.text();
  console.log("2fa enable", r.status, text.slice(0, 200));
  expect(r.status).toBe(200);
});
```

`client.ts`, bundled with esbuild into `public/client.js` and loaded by a one-line `public/index.html`

```ts
import { createAuthClient } from "better-auth/client";
import { passkeyClient } from "@better-auth/passkey/client";
const c = createAuthClient({ plugins: [passkeyClient()] });
(window as any).run = async () => {
  const out: Record<string, unknown> = {};
  const up = await c.signUp.email({ email: "pk@example.com", password: "correct horse battery", name: "PK" });
  out.signUp = up.error ?? "ok";
  const add = await c.passkey.addPasskey({ name: "virtual" });
  out.addPasskey = (add as any)?.error ?? "ok";
  await c.signOut();
  out.afterSignOut = (await c.getSession()).data;
  const pin = await c.signIn.passkey();
  out.passkeySignIn = (pin as any)?.error ?? "ok";
  out.session = (await c.getSession()).data?.user?.email ?? null;
  return out;
};
```

`pk.cjs`, run with Node against `wrangler dev --local --port 8787`

```js
const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  console.log("migrate:", await (await page.request.get("http://localhost:8787/migrate")).text());
  await page.goto("http://localhost:8787/");
  console.log(JSON.stringify(await page.evaluate(() => window.run()), null, 1));
  await browser.close();
})().catch((e) => { console.error(String(e).slice(0, 1500)); process.exit(1); });
```
