import { env } from "cloudflare:workers";
import {
  CreateInvitationResponse,
  ErrorBody,
  InvitationLookupResponse,
  InvitationsResponse,
  MemberResponse,
  MembersResponse,
  MeResponse,
  newId,
  ResetLinkResponse,
} from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { Browser } from "../sign-in/browser";
import { totp } from "../sign-in/totp";

// Sign-in and members (T0.7), through the Worker's own fetch, against the real
// migrations. The tests in this file share storage and run in order: the
// owner signs up first, then invites the others.

const owner = { email: "owner@example.com", password: "owner's long password", name: "Owner" };
const sam = { email: "sam@example.com", password: "sam's long password", name: "Sam" };
const alex = { email: "alex@example.com", password: "alex's long password", name: "Alex" };

const ownerBrowser = new Browser();
/** The owner's password after the reset-link tests recover it. */
const recoveredPassword = "the owner's recovered password";
const samBrowser = new Browser();
const alexBrowser = new Browser();

async function me(browser: Browser) {
  const response = await browser.api("GET", "/me");
  return { status: response.status, body: await response.json() };
}

async function code(response: Response) {
  return ErrorBody.parse(await response.json()).error.code;
}

async function invite(email: string, role: "admin" | "member" = "member", id = newId()) {
  const response = await ownerBrowser.api("POST", "/admin/invitations", { id, email, role });
  expect(response.status).toBe(201);
  const body = CreateInvitationResponse.parse(await response.json());
  return { ...body, token: new URL(body.link).hash.slice(1) };
}

async function userCount(email: string) {
  const row = await env.DB.prepare("SELECT count(*) AS n FROM user WHERE email = ?")
    .bind(email)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

describe("the first person on an empty install", () => {
  it("signs up without an invitation and becomes the owner", async () => {
    expect((await ownerBrowser.post("/sign-up/email", owner)).status).toBe(200);

    const { status, body } = await me(ownerBrowser);

    expect(status).toBe(200);
    const parsed = MeResponse.parse(body);
    expect(parsed.member).toMatchObject({ email: owner.email, role: "owner", status: "active" });
    expect(parsed.profiles).toEqual([{ id: parsed.member.id, displayName: "Owner" }]);
  });

  it("is asked for a second factor while they have only a password", async () => {
    const { body } = await me(ownerBrowser);

    expect(MeResponse.parse(body).signIn).toEqual({
      method: "session",
      password: true,
      passkeys: 0,
      totp: false,
      askForSecondFactor: true,
    });
  });
});

describe("an uninvited address", () => {
  it("cannot sign up, and leaves no row behind", async () => {
    const stranger = new Browser();
    const response = await stranger.post("/sign-up/email", {
      email: "stranger@example.com",
      password: "a stranger's password",
      name: "Stranger",
    });

    expect(response.status).toBe(403);
    expect(await userCount("stranger@example.com")).toBe(0);
  });

  it("cannot sign up with a made-up invitation", async () => {
    const response = await new Browser().post("/sign-up/email", {
      email: "stranger@example.com",
      password: "a stranger's password",
      name: "Stranger",
      invitation: "a".repeat(43),
    });

    expect(response.status).toBe(403);
  });
});

describe("invitations", () => {
  let samInvitation: Awaited<ReturnType<typeof invite>>;

  it("are made by the owner, with a link that carries its token after #", async () => {
    samInvitation = await invite(sam.email);
    const link = new URL(samInvitation.link);

    expect(link.origin).toBe(env.APP_ORIGIN);
    expect(link.pathname).toBe("/invitation");
    expect(link.search).toBe("");
    expect(samInvitation.token.length).toBeGreaterThanOrEqual(40);
    expect(samInvitation.invitation).toMatchObject({ email: sam.email, role: "member" });
  });

  it("keep only a hash of the token", async () => {
    const row = await env.DB.prepare("SELECT token_hash FROM invitations WHERE id = ?")
      .bind(samInvitation.invitation.id)
      .first<{ token_hash: string }>();

    expect(row?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row?.token_hash).not.toContain(samInvitation.token);
  });

  it("give the same link when asked twice with the same ID, and refuse the ID for another address", async () => {
    const again = await invite(sam.email, "member", samInvitation.invitation.id);
    expect(again.link).toBe(samInvitation.link);

    const other = await ownerBrowser.api("POST", "/admin/invitations", {
      id: samInvitation.invitation.id,
      email: "someone.else@example.com",
    });
    expect(other.status).toBe(409);
    expect(await code(other)).toBe("id_taken");
  });

  it("are listed while open", async () => {
    const response = await ownerBrowser.api("GET", "/admin/invitations");
    const { invitations } = InvitationsResponse.parse(await response.json());

    expect(invitations.map((i) => i.email)).toEqual([sam.email]);
  });

  it("can be looked up by token, without signing in, by the accept-invitation screen", async () => {
    const response = await new Browser().api("POST", "/invitations/lookup", {
      token: samInvitation.token,
    });

    expect(response.status).toBe(200);
    expect(InvitationLookupResponse.parse(await response.json()).email).toBe(sam.email);
    expect(
      (await new Browser().api("POST", "/invitations/lookup", { token: "b".repeat(43) })).status,
    ).toBe(404);
  });

  it("do not let another address sign up with the link", async () => {
    const response = await new Browser().post("/sign-up/email", {
      email: "stranger@example.com",
      password: "a stranger's password",
      name: "Stranger",
      invitation: samInvitation.token,
    });

    expect(response.status).toBe(403);
    expect(await userCount("stranger@example.com")).toBe(0);
  });

  it("let the invited address sign up, as a member", async () => {
    const response = await samBrowser.post("/sign-up/email", {
      ...sam,
      invitation: samInvitation.token,
    });
    expect(response.status).toBe(200);

    const { status, body } = await me(samBrowser);
    expect(status).toBe(200);
    expect(MeResponse.parse(body).member).toMatchObject({ email: sam.email, role: "member" });
  });

  it("are spent once accepted", async () => {
    const list = InvitationsResponse.parse(
      await (await ownerBrowser.api("GET", "/admin/invitations")).json(),
    );
    expect(list.invitations).toEqual([]);
    expect(
      (await new Browser().api("POST", "/invitations/lookup", { token: samInvitation.token }))
        .status,
    ).toBe(404);
  });

  it("refuse an address that is already a member", async () => {
    const response = await ownerBrowser.api("POST", "/admin/invitations", {
      id: newId(),
      email: "SAM@example.com",
    });

    expect(response.status).toBe(409);
    expect(await code(response)).toBe("already_a_member");
  });

  it("stop working once expired", async () => {
    const pending = await invite("late@example.com");
    await env.DB.prepare("UPDATE invitations SET expires_at = ? WHERE id = ?")
      .bind(new Date(Date.now() - 1000).toISOString(), pending.invitation.id)
      .run();

    expect(
      (await new Browser().api("POST", "/invitations/lookup", { token: pending.token })).status,
    ).toBe(404);
    const response = await new Browser().post("/sign-up/email", {
      email: "late@example.com",
      password: "a late password",
      name: "Late",
      invitation: pending.token,
    });
    expect(response.status).toBe(403);
  });

  it("take the token in the body, never the path (issue #25)", async () => {
    const response = await new Browser().api("GET", `/invitations/${samInvitation.token}`);

    expect([401, 404]).toContain(response.status);
    expect(await response.text()).not.toContain(sam.email);
  });

  it("give a new link when an ID is used again for another address, and the old one opens nothing (issue #25)", async () => {
    const id = newId();
    const first = await invite("first@example.com", "member", id);
    expect((await ownerBrowser.api("DELETE", `/admin/invitations/${id}`)).status).toBe(204);
    const second = await invite("second@example.com", "member", id);

    expect(second.token).not.toBe(first.token);
    expect(
      (await new Browser().api("POST", "/invitations/lookup", { token: first.token })).status,
    ).toBe(404);
    const found = await new Browser().api("POST", "/invitations/lookup", { token: second.token });
    expect(InvitationLookupResponse.parse(await found.json()).email).toBe("second@example.com");
  });

  it("let nobody in whose invitation expired between signing up and their first request (issue #25)", async () => {
    const pending = await invite("slow@example.com");
    const slow = new Browser();
    const signUp = await slow.post("/sign-up/email", {
      email: "slow@example.com",
      password: "a slow long password",
      name: "Slow",
      invitation: pending.token,
    });
    expect(signUp.status).toBe(200);
    await env.DB.prepare("UPDATE invitations SET expires_at = ? WHERE id = ?")
      .bind(new Date(Date.now() - 1000).toISOString(), pending.invitation.id)
      .run();

    expect((await slow.api("GET", "/me")).status).toBe(403);
    const member = await env.DB.prepare("SELECT id FROM members WHERE email = ?")
      .bind("slow@example.com")
      .first();
    expect(member).toBeNull();
  });

  it("can be withdrawn, and withdrawing again is not an error", async () => {
    const pending = await invite("withdrawn@example.com");

    expect(
      (await ownerBrowser.api("DELETE", `/admin/invitations/${pending.invitation.id}`)).status,
    ).toBe(204);
    expect(
      (await ownerBrowser.api("DELETE", `/admin/invitations/${pending.invitation.id}`)).status,
    ).toBe(204);
    const response = await new Browser().post("/sign-up/email", {
      email: "withdrawn@example.com",
      password: "a withdrawn password",
      name: "Withdrawn",
      invitation: pending.token,
    });
    expect(response.status).toBe(403);
  });
});

describe("the admin routes", () => {
  let samId = "";
  let ownerId = "";

  beforeAll(async () => {
    const { members } = MembersResponse.parse(
      await (await ownerBrowser.api("GET", "/admin/members")).json(),
    );
    samId = members.find((m) => m.email === sam.email)?.id ?? "";
    ownerId = members.find((m) => m.email === owner.email)?.id ?? "";
  });

  it("refuse a member who is not an admin", async () => {
    const response = await samBrowser.api("GET", "/admin/members");

    expect(response.status).toBe(403);
    expect(await code(response)).toBe("forbidden");
  });

  it("let the owner invite an admin, who can then list members", async () => {
    const { token } = await invite(alex.email, "admin");
    await alexBrowser.post("/sign-up/email", { ...alex, invitation: token });

    expect(MeResponse.parse((await me(alexBrowser)).body).member.role).toBe("admin");
    const response = await alexBrowser.api("GET", "/admin/members");
    expect(response.status).toBe(200);
    expect(MembersResponse.parse(await response.json()).members).toHaveLength(3);
  });

  it("do not let an admin make another admin, or act on the owner", async () => {
    const invitation = await alexBrowser.api("POST", "/admin/invitations", {
      id: newId(),
      email: "another.admin@example.com",
      role: "admin",
    });
    expect(invitation.status).toBe(403);

    const promote = await alexBrowser.api("PATCH", `/admin/members/${samId}`, {
      version: 1,
      role: "admin",
    });
    expect(promote.status).toBe(403);

    const disableOwner = await alexBrowser.api("PATCH", `/admin/members/${ownerId}`, {
      version: 1,
      status: "disabled",
    });
    expect(disableOwner.status).toBe(403);

    const resetOwner = await alexBrowser.api("POST", `/admin/members/${ownerId}/reset-link`);
    expect(resetOwner.status).toBe(403);
  });

  it("do not let the owner change their own role or status", async () => {
    const response = await ownerBrowser.api("PATCH", `/admin/members/${ownerId}`, {
      version: 1,
      status: "disabled",
    });

    expect(response.status).toBe(403);
  });

  it("answer 404 for a member who does not exist", async () => {
    const response = await ownerBrowser.api("PATCH", `/admin/members/${newId()}`, {
      version: 1,
      status: "disabled",
    });

    expect(response.status).toBe(404);
  });

  it("refuse a change made from a stale version, with the current row", async () => {
    const response = await ownerBrowser.api("PATCH", `/admin/members/${samId}`, {
      version: 7,
      status: "disabled",
    });

    expect(response.status).toBe(409);
    const body = await response.json();
    expect(ErrorBody.parse(body).error.code).toBe("version_conflict");
    expect(MemberResponse.parse(body).member).toMatchObject({ id: samId, version: 1 });
  });

  it("let an admin disable a member, which ends their sessions and stops them signing in", async () => {
    const response = await alexBrowser.api("PATCH", `/admin/members/${samId}`, {
      version: 1,
      status: "disabled",
    });
    expect(response.status).toBe(200);
    expect(MemberResponse.parse(await response.json()).member).toMatchObject({
      status: "disabled",
      version: 2,
    });

    // Their session is gone, so the cookie no longer signs them in.
    const { status, body } = await me(samBrowser);
    expect(status).toBe(401);
    expect(ErrorBody.parse(body).error.code).toBe("session_invalid");

    const again = new Browser();
    const signIn = await again.post("/sign-in/email", { email: sam.email, password: sam.password });
    expect(signIn.status).toBe(403);
    expect(await again.session()).toBeNull();
  });

  it("let them back in when enabled again", async () => {
    const response = await ownerBrowser.api("PATCH", `/admin/members/${samId}`, {
      version: 2,
      status: "active",
    });
    expect(response.status).toBe(200);

    const signIn = await samBrowser.post("/sign-in/email", {
      email: sam.email,
      password: sam.password,
    });
    expect(signIn.status).toBe(200);
    expect((await me(samBrowser)).status).toBe(200);
  });
});

describe("reset links", () => {
  let samId = "";

  beforeAll(async () => {
    const { members } = MembersResponse.parse(
      await (await ownerBrowser.api("GET", "/admin/members")).json(),
    );
    samId = members.find((m) => m.email === sam.email)?.id ?? "";
  });

  it("are made for a member by the owner, and set a new password once", async () => {
    const response = await ownerBrowser.api("POST", `/admin/members/${samId}/reset-link`);
    expect(response.status).toBe(201);
    const { link } = ResetLinkResponse.parse(await response.json());
    const url = new URL(link);
    expect(url.pathname).toBe("/reset-password");
    const token = url.hash.slice(1);

    const reset = await new Browser().post("/reset-password", {
      token,
      newPassword: "sam's brand new password",
    });
    expect(reset.status).toBe(200);
    const twice = await new Browser().post("/reset-password", {
      token,
      newPassword: "someone else's password",
    });
    expect(twice.status).toBe(400);

    // The reset ended Sam's sessions.
    expect((await me(samBrowser)).status).toBe(401);
    const oldPassword = await new Browser().post("/sign-in/email", {
      email: sam.email,
      password: sam.password,
    });
    expect(oldPassword.status).toBe(401);
    const newPassword = await samBrowser.post("/sign-in/email", {
      email: sam.email,
      password: "sam's brand new password",
    });
    expect(newPassword.status).toBe(200);
  });

  it("can be made by hand for a locked-out owner, as docs/operations.md says", async () => {
    // The same statement as the operations note, with its placeholders filled in.
    const token = "0123456789abcdef0123456789abcdef0123456789abcdef";
    await env.DB.prepare(
      `INSERT INTO verification (id, identifier, value, expires_at, created_at, updated_at) SELECT lower(hex(randomblob(16))), 'reset-password:${token}', id, (unixepoch() + 3600) * 1000, unixepoch() * 1000, unixepoch() * 1000 FROM user WHERE email = '${owner.email}';`,
    ).run();

    const reset = await new Browser().post("/reset-password", {
      token,
      newPassword: recoveredPassword,
    });
    expect(reset.status).toBe(200);
    const signIn = await ownerBrowser.post("/sign-in/email", {
      email: owner.email,
      password: recoveredPassword,
    });
    expect(signIn.status).toBe(200);
    expect((await me(ownerBrowser)).status).toBe(200);
  });

  it("cannot be asked for through the sign-in library's own route", async () => {
    const response = await new Browser().post("/request-password-reset", { email: sam.email });

    expect(response.status).toBe(404);
  });
});

describe("the second-factor prompt", () => {
  it("stops once the member turns on TOTP", async () => {
    const enable = await ownerBrowser.post("/two-factor/enable", { password: recoveredPassword });
    const { totpURI } = await enable.json<{ totpURI: string }>();
    await ownerBrowser.post("/two-factor/verify-totp", { code: await totp(totpURI) });

    const signIn = MeResponse.parse((await me(ownerBrowser)).body).signIn;
    expect(signIn).toMatchObject({ totp: true, askForSecondFactor: false });
  });
});
