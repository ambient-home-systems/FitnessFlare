import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  CreateInvitationResponse,
  MeResponse,
  newId,
  PASSWORD_RESET_NOTICE_DAYS,
  ResetLinkResponse,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app";
import { appBindings } from "../../src/data";
import { Browser } from "../sign-in/browser";

// A reset link cannot be hidden from its member (the T0.13 review). Whoever
// holds a link can set the member's password and sign in as them, so the
// owner or admin who makes one could keep it. Making one is now recorded
// before the link exists, and `/me` lists it to the member for
// PASSWORD_RESET_NOTICE_DAYS with nothing to dismiss it; using it ends the
// member's sessions and removes their passkeys, so they find out at once.

const owner = { email: "owner@example.com", password: "owner's long password", name: "Owner" };
const ada = { email: "ada@example.com", password: "ada's long password", name: "Ada" };
const sam = { email: "sam@example.com", password: "sam's long password", name: "Sam" };
const DAY = "2026-11-30";

const ownerBrowser = new Browser();
let adaBrowser: Browser;
let samBrowser: Browser;
let samId = "";
let samUserId = "";
const samsWater = newId();

async function join(person: typeof sam, role: "admin" | "member") {
  const made = await ownerBrowser.api("POST", "/admin/invitations", {
    id: newId(),
    email: person.email,
    role,
  });
  expect(made.status).toBe(201);
  const token = new URL(CreateInvitationResponse.parse(await made.json()).link).hash.slice(1);
  const browser = new Browser();
  expect((await browser.post("/sign-up/email", { ...person, invitation: token })).status).toBe(200);
  return { browser, me: await meOf(browser) };
}

async function meOf(browser: Browser): Promise<MeResponse> {
  const response = await browser.api("GET", "/me");
  expect(response.status).toBe(200);
  return MeResponse.parse(await response.json());
}

/** Gives a user a passkey, as the passkey plugin stores one. */
async function addPasskey(userId: string) {
  await env.DB.prepare(
    `INSERT INTO passkey (id, name, public_key, user_id, credential_id, counter, device_type, backed_up, created_at)
     VALUES (?, 'iPhone', 'a public key', ?, ?, 0, 'multiDevice', 1, ?)`,
  )
    .bind(newId(), userId, newId(), Date.now())
    .run();
}

async function passkeyCount(userId: string) {
  const row = await env.DB.prepare("SELECT count(*) AS n FROM passkey WHERE user_id = ?")
    .bind(userId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

async function resetCount() {
  const row = await env.DB.prepare("SELECT count(*) AS n FROM password_resets").first<{
    n: number;
  }>();
  return row?.n ?? 0;
}

async function makeLink(by: Browser, memberId: string) {
  const made = await by.api("POST", `/admin/members/${memberId}/reset-link`);
  expect(made.status).toBe(201);
  return new URL(ResetLinkResponse.parse(await made.json()).link).hash.slice(1);
}

beforeAll(async () => {
  expect((await ownerBrowser.post("/sign-up/email", owner)).status).toBe(200);
  expect((await ownerBrowser.api("GET", "/me")).status).toBe(200);
  adaBrowser = (await join(ada, "admin")).browser;
  const joined = await join(sam, "member");
  samBrowser = joined.browser;
  samId = joined.me.member.id;
  const user = await env.DB.prepare("SELECT id FROM user WHERE email = ?")
    .bind(sam.email)
    .first<{ id: string }>();
  samUserId = user?.id ?? "";
  await addPasskey(samUserId);

  const logged = await samBrowser.api("POST", "/profiles/me/water-entries", {
    id: samsWater,
    localDate: DAY,
    amountMl: 250,
  });
  expect(logged.status).toBe(201);
});

describe("a reset link made by an admin", () => {
  it("is listed to its member by /me, with who made it, and to nobody else", async () => {
    expect((await meOf(samBrowser)).passwordResets).toEqual([]);

    const before = Date.now();
    await makeLink(adaBrowser, samId);

    const [notice, ...others] = (await meOf(samBrowser)).passwordResets;
    expect(others).toEqual([]);
    expect(notice?.madeBy).toBe("Ada");
    expect(Date.parse(notice?.madeAt ?? "")).toBeGreaterThanOrEqual(before - 1000);
    expect((await meOf(adaBrowser)).passwordResets).toEqual([]);
    expect((await meOf(ownerBrowser)).passwordResets).toEqual([]);
  });

  it("when used, ends the member's sessions and removes their passkeys", async () => {
    expect(await passkeyCount(samUserId)).toBe(1);
    const token = await makeLink(adaBrowser, samId);

    // Ada keeps the link and uses it herself.
    const adaAsSam = new Browser();
    const reset = await adaAsSam.post("/reset-password", {
      token,
      newPassword: "ada's choice for sam",
    });
    expect(reset.status).toBe(200);

    expect((await samBrowser.api("GET", "/me")).status).toBe(401);
    expect(await passkeyCount(samUserId)).toBe(0);

    // She can sign in as Sam: a reset link is meant to let someone in. What
    // she cannot do is hide it. /me lists both links to whoever is signed in
    // as Sam, and nothing removes them.
    const signIn = await adaAsSam.post("/sign-in/email", {
      email: sam.email,
      password: "ada's choice for sam",
    });
    expect(signIn.status).toBe(200);
    const notices = (await meOf(adaAsSam)).passwordResets;
    expect(notices.map((n) => n.madeBy)).toEqual(["Ada", "Ada"]);
  });

  it("stays listed, with no route that dismisses or deletes it", async () => {
    for (const [method, path] of [
      ["DELETE", "/me/password-resets"],
      ["POST", "/me/password-resets/seen"],
      ["DELETE", `/admin/members/${samId}/password-resets`],
    ] as const) {
      const response = await adaBrowser.api(method, path);
      expect(response.status, `${method} ${path}`).toBe(404);
    }
    const rows = await env.DB.prepare(
      "SELECT count(*) AS n FROM password_resets WHERE member_id = ?",
    )
      .bind(samId)
      .first<{ n: number }>();
    expect(rows?.n).toBe(2);
  });

  it("is no longer listed after PASSWORD_RESET_NOTICE_DAYS, and is kept", async () => {
    const old = new Date(Date.now() - (PASSWORD_RESET_NOTICE_DAYS + 1) * 24 * 60 * 60 * 1000);
    await env.DB.prepare(
      "INSERT INTO password_resets (id, member_id, made_by_member_id, created_at) VALUES (?, ?, NULL, ?)",
    )
      .bind(newId(old.getTime()), samId, old.toISOString())
      .run();
    const signedIn = new Browser();
    expect(
      (
        await signedIn.post("/sign-in/email", {
          email: sam.email,
          password: "ada's choice for sam",
        })
      ).status,
    ).toBe(200);

    expect((await meOf(signedIn)).passwordResets).toHaveLength(2);
    expect(await resetCount()).toBe(3);
  });
});

describe("a reset link that cannot be made", () => {
  it("leaves no record: an admin cannot make one for the owner", async () => {
    const before = await resetCount();
    const ownerId = (await meOf(ownerBrowser)).member.id;

    const response = await adaBrowser.api("POST", `/admin/members/${ownerId}/reset-link`);

    expect(response.status).toBe(403);
    expect(await resetCount()).toBe(before);
  });

  it("is refused to a read-only credential, before any link is made", async () => {
    const before = await resetCount();
    const tokens = async () =>
      (
        await env.DB.prepare(
          "SELECT count(*) AS n FROM verification WHERE identifier LIKE 'reset-password:%'",
        ).first<{ n: number }>()
      )?.n ?? 0;
    const tokensBefore = await tokens();

    const response = await createApp().request(
      `http://localhost:8787/api/v1/admin/members/${samId}/reset-link`,
      { method: "POST", headers: { "sec-fetch-site": "same-origin" } },
      {
        ...appBindings(env),
        AUTH_MODE: "dev",
        DEV_MEMBER_EMAIL: owner.email,
        DEV_CREDENTIAL: "read-only",
      },
      createExecutionContext(),
    );

    expect(response.status).toBe(403);
    expect(await resetCount()).toBe(before);
    expect(await tokens()).toBe(tokensBefore);
  });
});
