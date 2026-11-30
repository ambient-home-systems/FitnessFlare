import { env } from "cloudflare:workers";
import { MeResponse } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { Browser } from "../sign-in/browser";

// Two people sign up at the same moment on an empty install (T0.7). Both may
// get past the sign-up check, which only reads; only one becomes a member, and
// that one is the owner. This file starts from an empty database.

describe("two sign-ups at the same moment on an empty install", () => {
  it("give one owner and no second member", async () => {
    const first = new Browser();
    const second = new Browser();
    await Promise.all([
      first.post("/sign-up/email", {
        email: "first@example.com",
        password: "the first password",
        name: "First",
      }),
      second.post("/sign-up/email", {
        email: "second@example.com",
        password: "the second password",
        name: "Second",
      }),
    ]);

    const answers = await Promise.all([first.api("GET", "/me"), second.api("GET", "/me")]);
    const statuses = answers.map((response) => response.status).sort();
    // One is the owner. The other either was refused at sign-up (401: no
    // session) or signed up and is not a member (403).
    expect(statuses[0]).toBe(200);
    expect([401, 403]).toContain(statuses[1]);

    const ok = answers.find((response) => response.status === 200);
    expect(MeResponse.parse(await ok?.json()).member.role).toBe("owner");
    const { results } = await env.DB.prepare("SELECT role FROM members").all<{ role: string }>();
    expect(results).toEqual([{ role: "owner" }]);
  });
});
