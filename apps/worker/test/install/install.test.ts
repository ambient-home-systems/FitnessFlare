import { InstallResponse, MeResponse } from "@fitnessflare/schema";
import { describe, expect, it } from "vitest";
import { Browser } from "../sign-in/browser";

// `GET /api/v1/install` (T0.12): whether anyone has signed up, with no sign-in.
// This file starts from an empty database, and the tests run in order.

async function firstRun(browser: Browser): Promise<boolean> {
  const response = await browser.api("GET", "/install");
  expect(response.status).toBe(200);
  return InstallResponse.parse(await response.json()).firstRun;
}

describe("whether the install is empty", () => {
  it("says so to anyone, signed in or not, while nobody has signed up", async () => {
    expect(await firstRun(new Browser())).toBe(true);
  });

  it("says no once a person has signed up, before their member row exists", async () => {
    const owner = new Browser();
    const signUp = await owner.post("/sign-up/email", {
      email: "first@example.com",
      password: "the first password",
      name: "First",
    });
    expect(signUp.status).toBe(200);
    // The library's user exists; the member is made on the first signed-in request.
    expect(await firstRun(new Browser())).toBe(false);

    const me = await owner.api("GET", "/me");
    expect(MeResponse.parse(await me.json()).member.role).toBe("owner");
    expect(await firstRun(new Browser())).toBe(false);
  });

  it("is a question and nothing else: no other method answers", async () => {
    const response = await new Browser().api("POST", "/install", {});
    expect(response.status).not.toBe(200);
  });
});
