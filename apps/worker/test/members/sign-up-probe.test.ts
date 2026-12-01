import { env } from "cloudflare:workers";
import { CreateInvitationResponse, MeResponse, newId } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { SIGN_UP_REFUSED } from "../../src/auth/middleware";
import { Browser } from "../sign-in/browser";

// Sign-up must not say whether an address belongs to a member (the T0.13
// review). The sign-in library looks the address up before its own sign-up
// hook runs, and answered 422 "already exists" for a member's address where
// any other address got the hook's 403. The Worker now checks the invitation
// first, so a refused sign-up answers the same whoever the address belongs to.

const owner = { email: "owner@example.com", password: "owner's long password", name: "Owner" };
const sam = { email: "sam@example.com", password: "sam's long password", name: "Sam" };
const nobody = "nobody@example.com";
const password = "a stranger's long password";

const ownerBrowser = new Browser();
/** An open invitation for an address that is nobody's yet. */
let otherInvitation = "";

async function invite(email: string): Promise<string> {
  const made = await ownerBrowser.api("POST", "/admin/invitations", { id: newId(), email });
  expect(made.status).toBe(201);
  return new URL(CreateInvitationResponse.parse(await made.json()).link).hash.slice(1);
}

async function answer(response: Response) {
  return { status: response.status, body: await response.text() };
}

async function userCount(email: string) {
  const row = await env.DB.prepare("SELECT count(*) AS n FROM user WHERE email = ?")
    .bind(email)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

beforeAll(async () => {
  expect((await ownerBrowser.post("/sign-up/email", owner)).status).toBe(200);
  expect((await ownerBrowser.api("GET", "/me")).status).toBe(200);

  const samBrowser = new Browser();
  const token = await invite(sam.email);
  expect((await samBrowser.post("/sign-up/email", { ...sam, invitation: token })).status).toBe(200);
  expect(MeResponse.parse(await (await samBrowser.api("GET", "/me")).json()).member.email).toBe(
    sam.email,
  );

  otherInvitation = await invite("invited@example.com");
});

describe("a sign-up the gate refuses", () => {
  it("answers the same for a member's address as for an address nobody has", async () => {
    const forMember = await answer(
      await new Browser().post("/sign-up/email", { email: sam.email, password, name: "X" }),
    );
    const forNobody = await answer(
      await new Browser().post("/sign-up/email", { email: nobody, password, name: "X" }),
    );

    expect(forNobody).toEqual({ status: 403, body: JSON.stringify(SIGN_UP_REFUSED) });
    expect(forMember).toEqual(forNobody);
  });

  it("answers the same with a made-up invitation, or another address's", async () => {
    for (const invitation of ["a".repeat(43), otherInvitation]) {
      const forMember = await answer(
        await new Browser().post("/sign-up/email", {
          email: sam.email,
          password,
          name: "X",
          invitation,
        }),
      );
      const forNobody = await answer(
        await new Browser().post("/sign-up/email", {
          email: nobody,
          password,
          name: "X",
          invitation,
        }),
      );

      expect(forNobody.status).toBe(403);
      expect(forMember).toEqual(forNobody);
    }
  });

  it("answers the same when the body is a form", async () => {
    const asForm = (email: string) =>
      new Browser().send("/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ email, password, name: "X" }).toString(),
      });

    const forMember = await answer(await asForm(sam.email));
    const forNobody = await answer(await asForm(nobody));

    expect(forNobody.status).toBe(403);
    expect(forMember).toEqual(forNobody);
  });

  it("answers the same at any spelling of the path the library might accept", async () => {
    for (const path of [
      "/sign-up/email/",
      "//sign-up/email",
      "/sign-up//email",
      "/Sign-Up/Email",
    ]) {
      const forMember = await answer(
        await new Browser().post(path, { email: sam.email, password, name: "X" }),
      );
      const forNobody = await answer(
        await new Browser().post(path, { email: nobody, password, name: "X" }),
      );

      expect(forMember, path).toEqual(forNobody);
    }
  });

  it("leaves no user behind", async () => {
    expect(await userCount(nobody)).toBe(0);
    expect(await userCount(sam.email)).toBe(1);
  });
});

describe("a sign-up the gate lets through", () => {
  it("still signs up the invited address", async () => {
    const response = await new Browser().post("/sign-up/email", {
      email: "invited@example.com",
      password,
      name: "Invited",
      invitation: otherInvitation,
    });

    expect(response.status).toBe(200);
  });
});
