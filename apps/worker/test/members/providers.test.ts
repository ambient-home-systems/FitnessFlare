import { env } from "cloudflare:workers";
import { ErrorBody, MeResponse, newId } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { appBindings } from "../../src/data";
import { Browser } from "../sign-in/browser";

// The sign-in middleware's providers, the same-origin check and the rate
// limit (T0.7). The tests in this file share storage: the owner signs up first.

const owner = { email: "owner@example.com", password: "owner's long password", name: "Owner" };
const ownerBrowser = new Browser();

const dev = { AUTH_MODE: "dev", DEV_MEMBER_EMAIL: owner.email };

/** The app with these extra settings, as `wrangler dev` would give it from `.dev.vars`. */
function request(url: string, init: RequestInit = {}, vars: Record<string, string> = {}) {
  return createApp().request(url, init, { ...appBindings(env), ...vars });
}

async function code(response: Response) {
  return ErrorBody.parse(await response.json()).error.code;
}

beforeAll(async () => {
  await ownerBrowser.post("/sign-up/email", owner);
  expect((await ownerBrowser.api("GET", "/me")).status).toBe(200);
});

describe("the session provider", () => {
  it("refuses a session cookie that is not valid with 401, and never falls through", async () => {
    // The dev provider would sign this request in, if it were asked.
    const response = await request(
      "http://localhost:8787/api/v1/me",
      { headers: { cookie: "better-auth.session_token=not-a-session" } },
      dev,
    );

    expect(response.status).toBe(401);
    expect(await code(response)).toBe("session_invalid");
  });

  it("answers 503 rather than guess when sign-in is not set up", async () => {
    const response = await request(
      "https://fitnessflare.test/api/v1/me",
      { headers: { cookie: "__Secure-better-auth.session_token=anything" } },
      { AUTH_SECRET: "" },
    );

    expect(response.status).toBe(503);
    expect(await code(response)).toBe("auth_not_configured");
  });

  it("passes on the cookie the library sends when it extends a session", async () => {
    // Make the session look a few days old, so the library extends it.
    await env.DB.prepare("UPDATE session SET expires_at = ?")
      .bind(Date.now() + 2 * 86_400_000)
      .run();

    const response = await ownerBrowser.api("GET", "/me");

    expect(response.status).toBe(200);
    const cookie = response.headers
      .getSetCookie()
      .find((line) => line.startsWith("__Secure-better-auth.session_token="));
    expect(cookie).toMatch(/Max-Age=604800/i);
  });
});

describe("the dev provider", () => {
  it("signs in the member named in .dev.vars, on localhost", async () => {
    const response = await request("http://localhost:8787/api/v1/me", {}, dev);

    expect(response.status).toBe(200);
    const body = MeResponse.parse(await response.json());
    expect(body.member.email).toBe(owner.email);
    expect(body.signIn).toMatchObject({ method: "dev", askForSecondFactor: false });
  });

  it.each([
    "https://fitnessflare.test",
    "https://localhost.example.com",
    "http://127.0.0.1.example.com",
  ])("is refused at %s", async (origin) => {
    const response = await request(`${origin}/api/v1/me`, {}, dev);

    expect(response.status).toBe(401);
    expect(await code(response)).toBe("unauthenticated");
  });

  it("is off unless AUTH_MODE is dev", async () => {
    const response = await request(
      "http://localhost:8787/api/v1/me",
      {},
      { DEV_MEMBER_EMAIL: owner.email },
    );

    expect(response.status).toBe(401);
  });

  it("gives nothing to an address that is not a member", async () => {
    const response = await request(
      "http://localhost:8787/api/v1/me",
      {},
      { AUTH_MODE: "dev", DEV_MEMBER_EMAIL: "nobody@example.com" },
    );

    expect(response.status).toBe(403);
    expect(await code(response)).toBe("not_a_member");
  });
});

describe("the same-origin check", () => {
  it("refuses a form post from another site to the app's own routes", async () => {
    const response = await ownerBrowser.fetch("/api/v1/admin/invitations", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "sec-fetch-site": "cross-site",
      },
      body: `id=${newId()}&email=someone%40example.com`,
    });

    expect(response.status).toBe(403);
    expect(await code(response)).toBe("cross_site_request");
  });

  it("refuses a form post from another site to the sign-in library", async () => {
    const elsewhere = new Browser("https://elsewhere.example.com");
    const response = await elsewhere.fetch("/api/v1/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: `email=${encodeURIComponent(owner.email)}&password=guess`,
    });

    expect(response.status).toBe(403);
    expect(await code(response)).toBe("cross_site_request");
  });

  it("lets reads through, and writes with a JSON body", async () => {
    expect((await ownerBrowser.api("GET", "/admin/members")).status).toBe(200);
    const invitation = await ownerBrowser.api("POST", "/admin/invitations", {
      id: newId(),
      email: "someone@example.com",
    });
    expect(invitation.status).toBe(201);
  });
});

describe("the sign-in rate limit", () => {
  it("answers 429 once one address has made 20 sign-in writes in a minute", async () => {
    const busy = new Browser();
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) {
      // Signing out is a write the library's own limiter allows 100 times in 10 seconds.
      statuses.push((await busy.post("/sign-out")).status);
    }

    expect(statuses.slice(0, 20).every((status) => status !== 429)).toBe(true);
    expect(statuses[20]).toBe(429);
    const last = await busy.post("/sign-out");
    expect(await code(last)).toBe("rate_limited");

    // Another address is not held up.
    expect((await new Browser().post("/sign-out")).status).not.toBe(429);
  });

  it("counts invitation lookups too", async () => {
    const guesser = new Browser();
    let status = 0;
    for (let i = 0; i < 21; i++) {
      const token = `${"c".repeat(40)}${i}`;
      status = (await guesser.api("POST", "/invitations/lookup", { token })).status;
    }

    expect(status).toBe(429);
  });
});
