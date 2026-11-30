import { describe, expect, it } from "vitest";
import { newId } from "./id";
import { CreateInvitationRequest, UpdateMemberRequest } from "./members";

describe("CreateInvitationRequest", () => {
  it("lower-cases and trims the address, and invites a member by default", () => {
    const id = newId();

    expect(CreateInvitationRequest.parse({ id, email: "  Sam@Example.COM " })).toEqual({
      id,
      email: "sam@example.com",
      role: "member",
    });
  });

  it("never invites an owner", () => {
    expect(
      CreateInvitationRequest.safeParse({ id: newId(), email: "a@example.com", role: "owner" })
        .success,
    ).toBe(false);
  });

  it("refuses something that is not an address", () => {
    expect(CreateInvitationRequest.safeParse({ id: newId(), email: "nobody" }).success).toBe(false);
  });
});

describe("UpdateMemberRequest", () => {
  it("needs something to change", () => {
    expect(UpdateMemberRequest.safeParse({ version: 1 }).success).toBe(false);
    expect(UpdateMemberRequest.safeParse({ version: 1, status: "disabled" }).success).toBe(true);
  });

  it("never makes anyone the owner, and takes no other field", () => {
    expect(UpdateMemberRequest.safeParse({ version: 1, role: "owner" }).success).toBe(false);
    expect(
      UpdateMemberRequest.safeParse({ version: 1, status: "active", email: "x" }).success,
    ).toBe(false);
  });
});
