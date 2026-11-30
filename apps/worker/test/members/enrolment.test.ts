import { env } from "cloudflare:workers";
import { CreateInvitationResponse, MeResponse, newId } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { appBindings, memberForSignIn, systemScope } from "../../src/data";
import { Browser } from "../sign-in/browser";

// Who gets a member row on their first request, decided in one batch (T0.7).
// This file starts from an empty database.

const scope = systemScope(appBindings(env).database, "test");
const ownerBrowser = new Browser();
let ownerUserId = "";
const lateUserId = "a-user-who-slipped-through";

describe("on an install with no members", () => {
  it("the first user the library made becomes the owner, even if a later one asks first", async () => {
    await ownerBrowser.post("/sign-up/email", {
      email: "owner@example.com",
      password: "owner's long password",
      name: "Owner",
    });
    const owner = await env.DB.prepare("SELECT id, created_at FROM user").first<{
      id: string;
      created_at: number;
    }>();
    ownerUserId = owner?.id ?? "";
    // A second user who got past the sign-up check at the same moment.
    const later = (owner?.created_at ?? 0) + 1;
    await env.DB.prepare(
      "INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES (?, 'Late', 'late@example.com', 0, ?, ?)",
    )
      .bind(lateUserId, later, later)
      .run();

    const late = {
      authUserId: lateUserId,
      email: "late@example.com",
      displayName: "Late",
      userCreatedAt: new Date(later).toISOString(),
    };
    const first = {
      authUserId: ownerUserId,
      email: "owner@example.com",
      displayName: "Owner",
      userCreatedAt: new Date(owner?.created_at ?? 0).toISOString(),
    };
    const [lateMember, ownerMember] = await Promise.all([
      memberForSignIn(scope, late),
      memberForSignIn(scope, first),
    ]);

    expect(lateMember).toBeNull();
    expect(ownerMember?.role).toBe("owner");
    // Asking again changes nothing.
    expect((await memberForSignIn(scope, first))?.id).toBe(ownerMember?.id);
    expect(await memberForSignIn(scope, late)).toBeNull();
  });
});

describe("a user who was never let in", () => {
  it("cannot claim an invitation made after they signed up", async () => {
    const response = await ownerBrowser.api("POST", "/admin/invitations", {
      id: newId(),
      email: "late@example.com",
    });
    expect(response.status).toBe(201);
    const { link } = CreateInvitationResponse.parse(await response.json());

    // Inviting the address removed the sign-in that was never let in, so
    // nobody but the holder of the link can become this member.
    const left = await env.DB.prepare("SELECT count(*) AS n FROM user WHERE id = ?")
      .bind(lateUserId)
      .first<{ n: number }>();
    expect(left?.n).toBe(0);

    const invitee = new Browser();
    const signUp = await invitee.post("/sign-up/email", {
      email: "late@example.com",
      password: "the invitee's password",
      name: "Invitee",
      invitation: new URL(link).hash.slice(1),
    });
    expect(signUp.status).toBe(200);
    const me = MeResponse.parse(await (await invitee.api("GET", "/me")).json());
    expect(me.member).toMatchObject({ email: "late@example.com", role: "member" });
  });
});
