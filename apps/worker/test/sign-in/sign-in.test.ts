import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import { Browser } from "./browser";
import { totp } from "./totp";

// The sign-in spike's checks (T0.6), through the Worker's own fetch, against
// the real migrations. Storage is shared by the tests in this file, and they
// run in order: the owner signs up first, and everything after builds on that.

const owner = { email: "owner@example.com", password: "correct horse battery", name: "Owner" };

describe("the sign-in library's tables", () => {
  it("are made by the migrations, with the names the library generated", async () => {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT IN ('d1_migrations', 'sqlite_sequence') ORDER BY name",
    ).all<{ name: string }>();

    expect(results.map((row) => row.name)).toEqual(
      expect.arrayContaining([
        "account",
        "passkey",
        "rate_limit",
        "session",
        "two_factor",
        "user",
        "verification",
      ]),
    );
  });
});

describe("email and password", () => {
  const browser = new Browser();

  it("lets the first person on an empty install sign up", async () => {
    const response = await browser.post("/sign-up/email", owner);

    expect(response.status).toBe(200);
    expect((await browser.session())?.user.email).toBe(owner.email);
  });

  it("refuses anyone else without an invitation", async () => {
    const stranger = new Browser();
    const response = await stranger.post("/sign-up/email", {
      email: "second@example.com",
      password: "another good password",
      name: "Second",
    });

    expect(response.status).toBe(403);
    expect(await stranger.session()).toBeNull();
    const { results } = await env.DB.prepare("SELECT email FROM user").all<{ email: string }>();
    expect(results).toEqual([{ email: owner.email }]);
  });

  it("signs out, then signs in and reads the session from the cookie", async () => {
    expect((await browser.post("/sign-out")).status).toBe(200);
    expect(await browser.session()).toBeNull();

    const response = await browser.post("/sign-in/email", {
      email: owner.email,
      password: owner.password,
    });

    expect(response.status).toBe(200);
    expect([...browser.cookies.keys()]).toContain("__Secure-better-auth.session_token");
    const cookie = response.headers
      .getSetCookie()
      .find((line) => line.startsWith("__Secure-better-auth.session_token="));
    // Not readable by scripts, sent only over https, and not on cross-site posts.
    expect(cookie).toMatch(/; HttpOnly/i);
    expect(cookie).toMatch(/; Secure/i);
    expect(cookie).toMatch(/; SameSite=Lax/i);
    expect(cookie).not.toMatch(/; Domain=/i);
    expect((await browser.session())?.user.email).toBe(owner.email);
  });

  it("refuses a wrong password", async () => {
    const other = new Browser();
    const response = await other.post("/sign-in/email", {
      email: owner.email,
      password: "not the password",
    });

    expect(response.status).toBe(401);
    expect(await other.session()).toBeNull();
  });

  it("stores the session with the address Cloudflare reports", async () => {
    const { results } = await env.DB.prepare(
      "SELECT ip_address FROM session ORDER BY created_at DESC LIMIT 1",
    ).all<{ ip_address: string }>();

    expect(results[0]?.ip_address).toBe(browser.address);
  });
});

describe("the origin check", () => {
  it("refuses a write sent from another origin", async () => {
    const elsewhere = new Browser("https://elsewhere.example.com");
    const response = await elsewhere.post("/sign-in/email", {
      email: owner.email,
      password: owner.password,
    });

    expect(response.status).toBe(403);
    expect(await elsewhere.session()).toBeNull();
  });
});

describe("rate limits", () => {
  it("allow three sign-in attempts from one address in ten seconds, then answer 429", async () => {
    const guesser = new Browser();
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      const response = await guesser.post("/sign-in/email", {
        email: owner.email,
        password: `guess ${i}`,
      });
      statuses.push(response.status);
    }

    expect(statuses).toEqual([401, 401, 401, 429]);
    // Kept in D1, not in the Worker's memory.
    const { results } = await env.DB.prepare("SELECT key FROM rate_limit").all<{ key: string }>();
    expect(results.some((row) => row.key.includes(guesser.address))).toBe(true);
  });
});

describe("passkeys", () => {
  const browser = new Browser();

  beforeAll(async () => {
    await browser.post("/sign-in/email", { email: owner.email, password: owner.password });
  });

  it("gives registration options for the app's own host as the relying party", async () => {
    const response = await browser.get("/passkey/generate-register-options");
    const options = await response.json<{
      challenge: string;
      rp: { id: string; name: string };
      user: { name: string };
    }>();

    expect(response.status).toBe(200);
    expect(options.challenge.length).toBeGreaterThan(20);
    expect(options.rp).toEqual({ id: "fitnessflare.test", name: "FitnessFlare" });
    expect(options.user.name).toBe(owner.email);
  });

  it("refuses registration options without a session", async () => {
    const response = await new Browser().get("/passkey/generate-register-options");

    expect(response.status).toBe(401);
  });

  it("gives sign-in options to anyone, for the app's own host", async () => {
    const response = await new Browser().get("/passkey/generate-authenticate-options");
    const options = await response.json<{ challenge: string; rpId: string }>();

    expect(response.status).toBe(200);
    expect(options.rpId).toBe("fitnessflare.test");
  });
});

describe("TOTP", () => {
  const browser = new Browser();
  let otpauth = "";
  let backupCodes: string[] = [];

  beforeAll(async () => {
    await browser.post("/sign-in/email", { email: owner.email, password: owner.password });
  });

  it("is enabled with the password, giving an otpauth address and backup codes", async () => {
    const response = await browser.post("/two-factor/enable", { password: owner.password });
    const body = await response.json<{ totpURI: string; backupCodes: string[] }>();

    expect(response.status).toBe(200);
    otpauth = body.totpURI;
    backupCodes = body.backupCodes;
    const url = new URL(otpauth);
    expect(url.protocol).toBe("otpauth:");
    expect(url.searchParams.get("issuer")).toBe("FitnessFlare");
    expect(backupCodes.length).toBeGreaterThanOrEqual(8);
    // Not on until a first code proves the authenticator app has the secret.
    expect((await browser.session())?.user.twoFactorEnabled).toBe(false);
  });

  it("is switched on by the first correct code", async () => {
    const response = await browser.post("/two-factor/verify-totp", { code: await totp(otpauth) });

    expect(response.status).toBe(200);
    expect((await browser.session())?.user.twoFactorEnabled).toBe(true);
  });

  it("then asks a password sign-in for a code before giving a session", async () => {
    const phone = new Browser();
    const first = await phone.post("/sign-in/email", {
      email: owner.email,
      password: owner.password,
    });

    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ twoFactorRedirect: true });
    expect(await phone.session()).toBeNull();

    const wrong = await phone.post("/two-factor/verify-totp", { code: "000000" });
    expect(wrong.status).toBe(401);
    expect(await phone.session()).toBeNull();

    // The code for the next period: the one just used to switch TOTP on may
    // be refused as a replay. The library accepts one period either side.
    const second = await phone.post("/two-factor/verify-totp", {
      code: await totp(otpauth, Date.now() + 30_000),
    });
    expect(second.status).toBe(200);
    expect((await phone.session())?.user.email).toBe(owner.email);
  });

  it("accepts a backup code once, in place of a code", async () => {
    const code = backupCodes[0] ?? "";
    const tablet = new Browser();
    await tablet.post("/sign-in/email", { email: owner.email, password: owner.password });
    const used = await tablet.post("/two-factor/verify-backup-code", { code });

    expect(used.status).toBe(200);
    expect((await tablet.session())?.user.email).toBe(owner.email);

    const again = new Browser();
    await again.post("/sign-in/email", { email: owner.email, password: owner.password });
    const reused = await again.post("/two-factor/verify-backup-code", { code });
    expect(reused.status).toBe(401);
    expect(await again.session()).toBeNull();
  });

  it("stores the secret and the backup codes encrypted, never as given", async () => {
    const row = await env.DB.prepare("SELECT secret, backup_codes FROM two_factor").first<{
      secret: string;
      backup_codes: string;
    }>();
    const plainSecret = new URL(otpauth).searchParams.get("secret") ?? "";

    expect(row?.secret).not.toContain(plainSecret);
    expect(row?.backup_codes).not.toContain(backupCodes[1]);
  });
});
