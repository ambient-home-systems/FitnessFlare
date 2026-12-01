import { env } from "cloudflare:workers";
import { newId } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { asMember } from "../matrix/request";
import { Browser } from "../sign-in/browser";

// A read-only credential writes nothing (implementation plan §4.1), even
// where a route writes through the sign-in library, which knows nothing of the
// limit. Found by the T0.13 review (issue #20): inviting an address deleted the
// library's user behind it before the route was refused.

const owner = { email: "owner@example.com", password: "owner's long password", name: "Owner" };

async function count(sql: string, ...values: string[]) {
  const row = await env.DB.prepare(sql)
    .bind(...values)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

beforeAll(async () => {
  const browser = new Browser();
  expect((await browser.post("/sign-up/email", owner)).status).toBe(200);
  expect((await browser.api("GET", "/me")).status).toBe(200);
});

describe("the owner, with a read-only credential", () => {
  it("still reads the admin routes", async () => {
    const response = await asMember(owner.email, "GET", "/admin/members", undefined, {
      readOnly: true,
    });
    expect(response.status).toBe(200);
  });

  it("cannot delete a sign-in by inviting its address", async () => {
    // Someone who signed up and was never let in: a user with no member.
    const waiting = "waiting@example.com";
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO user (id, name, email, email_verified, created_at, updated_at, two_factor_enabled)
       VALUES (?, 'Waiting', ?, 0, ?, ?, 0)`,
    )
      .bind(newId(), waiting, now, now)
      .run();

    const response = await asMember(
      owner.email,
      "POST",
      "/admin/invitations",
      { id: newId(), email: waiting },
      { readOnly: true },
    );

    expect(response.status).toBe(403);
    expect(
      await count("SELECT count(*) AS n FROM user WHERE email = ?", waiting),
      "the sign-in library's user was deleted",
    ).toBe(1);
    expect(await count("SELECT count(*) AS n FROM invitations WHERE email = ?", waiting)).toBe(0);
  });

  it("is refused every other write, before its body is read", async () => {
    for (const [method, path] of [
      ["PATCH", `/admin/members/${newId()}`],
      ["DELETE", `/admin/invitations/${newId()}`],
      ["POST", `/admin/members/${newId()}/reset-link`],
    ] as const) {
      const response = await asMember(owner.email, method, path, "not even JSON", {
        readOnly: true,
      });
      expect(response.status, `${method} ${path}`).toBe(403);
    }
  });
});
