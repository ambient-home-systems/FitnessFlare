import { ErrorBody, MemberResponse, MeResponse } from "@fitnessflare/schema";
import { beforeAll, describe, expect, it } from "vitest";
import { asMember } from "../matrix/request";
import { Browser } from "../sign-in/browser";

// A member's own time zone (T1.20, feature spec §13.1): `PATCH /me` changes
// the signed-in member's row and no other, at the version they read, to a
// zone the runtime knows; a read-only credential changes nothing.

const owner = { email: "owner@example.com", password: "owner's long password", name: "Owner" };
const browser = new Browser();

async function current() {
  return MeResponse.parse(await (await browser.api("GET", "/me")).json()).member;
}

beforeAll(async () => {
  expect((await browser.post("/sign-up/email", owner)).status).toBe(200);
  expect((await browser.api("GET", "/me")).status).toBe(200);
});

describe("the member's own time zone", () => {
  it("changes, at the version read", async () => {
    const before = await current();
    expect(before.timeZone).toBe("UTC");
    const response = await browser.api("PATCH", "/me", {
      version: before.version,
      timeZone: "Asia/Kathmandu",
    });
    expect(response.status).toBe(200);
    const { member } = MemberResponse.parse(await response.json());
    expect(member).toMatchObject({ id: before.id, timeZone: "Asia/Kathmandu" });
    expect(member.version).toBe(before.version + 1);
    expect((await current()).timeZone).toBe("Asia/Kathmandu");
  });

  it("answers a stale version with the member as they now are, changing nothing", async () => {
    const now = await current();
    const response = await browser.api("PATCH", "/me", {
      version: now.version - 1,
      timeZone: "Europe/London",
    });
    expect(response.status).toBe(409);
    expect(MemberResponse.parse(await response.json()).member.timeZone).toBe("Asia/Kathmandu");
    expect((await current()).timeZone).toBe("Asia/Kathmandu");
  });

  it("refuses a zone the runtime does not know, and anything but the zone", async () => {
    const now = await current();
    const unknown = await browser.api("PATCH", "/me", {
      version: now.version,
      timeZone: "Mars/Olympus",
    });
    expect(unknown.status).toBe(400);
    const more = await browser.api("PATCH", "/me", {
      version: now.version,
      timeZone: "UTC",
      role: "member",
    });
    expect(more.status).toBe(400);
    expect(ErrorBody.parse(await more.json()).error.code).toBeTruthy();
    expect(await current()).toMatchObject({ timeZone: "Asia/Kathmandu", role: "owner" });
  });

  it("is not changed with a read-only credential", async () => {
    const now = await current();
    const response = await asMember(
      owner.email,
      "PATCH",
      "/me",
      { version: now.version, timeZone: "UTC" },
      { readOnly: true },
    );
    expect(response.status).toBe(403);
    expect((await current()).timeZone).toBe("Asia/Kathmandu");
  });
});
