import type { Invitation, Member, MeResponse } from "@fitnessflare/schema";
import { alex, alexMe, FIXTURE_TIME, robin, sam } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as auth from "../../api/auth";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, stubApi } from "../../test-utils";

// The reset page talks to the sign-in library's client, which is stood in for here.
vi.mock("../../api/auth", async (actual) => ({
  ...(await actual<typeof import("../../api/auth")>()),
  resetPassword: vi.fn(),
}));

afterEach(() => {
  cleanup();
  markSignedIn();
});

const ok = (body: unknown, status = 200) => ({ status, body });
const refusal = (status: number, code: string, extra: object = {}) => ({
  status,
  body: { error: { code, message: code }, ...extra },
});
const meAs = (member: Member): MeResponse => ({ ...alexMe, member });
const jordan: Invitation = {
  id: "00000000-0000-7000-8000-500000000001",
  email: "jordan@example.com",
  role: "member",
  invitedByMemberId: alex.id,
  expiresAt: "2099-01-01T00:00:00.000Z",
  createdAt: FIXTURE_TIME,
};

describe("the household page", () => {
  it("lists the members and the invitations waiting, and withdraws one", async () => {
    let invitations = [jordan];
    const calls = stubApi({
      "GET /me": ok(alexMe),
      "GET /admin/members": ok({ members: [alex, robin, sam] }),
      "GET /admin/invitations": () => ok({ invitations }),
      [`DELETE /admin/invitations/${jordan.id}`]: () => {
        invitations = [];
        return { status: 204 };
      },
    });
    await renderAt("/more/household");

    expect(await screen.findByRole("link", { name: /^Robin.*Admin$/ })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: strings.household.withdrawFor(jordan.email) }),
    );
    expect(await screen.findByText(strings.household.noInvitations)).toBeTruthy();
    expect(calls).toContain(`DELETE /admin/invitations/${jordan.id}`);
  });

  it("is not for members: they are taken to More, and the way in is not shown", async () => {
    const calls = stubApi({ "GET /me": ok(meAs(sam)) });
    const { router } = await renderAt("/more/household");

    await waitFor(() => expect(router.state.location.pathname).toBe("/more"));
    expect(await screen.findByText(strings.more.signedInAs(sam.displayName))).toBeTruthy();
    expect(screen.queryByText(strings.household.moreRow)).toBeNull();
    expect(calls.some((call) => call.includes("/admin/"))).toBe(false);
  });

  it("is reached from More by the owner", async () => {
    stubApi({ "GET /me": ok(alexMe) });
    await renderAt("/more");
    expect(await screen.findByRole("link", { name: strings.household.moreRow })).toBeTruthy();
  });
});

describe("inviting someone", () => {
  it("makes the invitation with a new ID and shows the link to send", async () => {
    let sent: unknown;
    const realFetch = globalThis.fetch;
    stubApi({
      "GET /me": ok(alexMe),
      "POST /admin/invitations": () =>
        ok(
          {
            invitation: { ...jordan, role: "admin" },
            link: "https://app.example.com/invitation#token",
          },
          201,
        ),
    });
    const stubbed = globalThis.fetch;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") sent = JSON.parse(String(init.body));
      return stubbed(input, init);
    });
    await renderAt("/more/household/invite");

    fireEvent.change(await screen.findByLabelText(strings.invite.email), {
      target: { value: "jordan@example.com" },
    });
    fireEvent.click(screen.getByRole("radio", { name: /Admin/ }));
    fireEvent.click(screen.getByRole("button", { name: strings.invite.create }));

    expect(await screen.findByText("https://app.example.com/invitation#token")).toBeTruthy();
    expect(sent).toMatchObject({ email: "jordan@example.com", role: "admin" });
    expect((sent as { id: string }).id).toMatch(/^[0-9a-f-]{8}-[0-9a-f]{4}-7/);
    vi.stubGlobal("fetch", realFetch);
  });

  it("says when the address already belongs to a member", async () => {
    stubApi({
      "GET /me": ok(alexMe),
      "POST /admin/invitations": refusal(409, "already_a_member"),
    });
    await renderAt("/more/household/invite");
    fireEvent.change(await screen.findByLabelText(strings.invite.email), {
      target: { value: sam.email },
    });
    fireEvent.click(screen.getByRole("button", { name: strings.invite.create }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      strings.invite.problems.alreadyMember,
    );
  });
});

describe("a member's sign-in", () => {
  it("makes a reset link to send", async () => {
    stubApi({
      "GET /me": ok(alexMe),
      "GET /admin/members": ok({ members: [alex, robin, sam] }),
      [`POST /admin/members/${sam.id}/reset-link`]: ok(
        {
          link: "https://app.example.com/reset-password#token",
          expiresAt: "2026-11-03T12:00:00.000Z",
        },
        201,
      ),
    });
    await renderAt(`/more/household/${sam.id}`);

    expect(await screen.findByRole("heading", { level: 1, name: sam.displayName })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: strings.member.resetLink }));
    expect(await screen.findByText("https://app.example.com/reset-password#token")).toBeTruthy();
  });

  it("asks before turning sign-in off, then shows it off", async () => {
    stubApi({
      "GET /me": ok(alexMe),
      "GET /admin/members": ok({ members: [alex, sam] }),
      [`PATCH /admin/members/${sam.id}`]: ok({
        member: { ...sam, status: "disabled", version: 2 },
      }),
    });
    await renderAt(`/more/household/${sam.id}`);

    fireEvent.click(await screen.findByRole("button", { name: strings.member.turnOff }));
    fireEvent.click(screen.getByRole("button", { name: strings.member.confirmOff.confirm }));
    expect(await screen.findByText(strings.member.off(sam.displayName))).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.member.turnOn })).toBeTruthy();
  });

  it("shows the member as they now stand when someone else changed them first", async () => {
    stubApi({
      "GET /me": ok(alexMe),
      "GET /admin/members": ok({ members: [alex, sam] }),
      [`PATCH /admin/members/${sam.id}`]: refusal(409, "version_conflict", {
        member: { ...sam, role: "admin", version: 2 },
      }),
    });
    await renderAt(`/more/household/${sam.id}`);

    fireEvent.click(await screen.findByRole("button", { name: strings.member.makeAdmin }));
    expect((await screen.findByRole("alert")).textContent).toBe(strings.member.problems.conflict);
    expect(screen.getByRole("button", { name: strings.member.makeMember })).toBeTruthy();
  });

  it("says when the member is no longer in the household", async () => {
    stubApi({ "GET /me": ok(alexMe), "GET /admin/members": ok({ members: [alex] }) });
    await renderAt(`/more/household/${sam.id}`);
    expect(await screen.findByText(strings.member.problems.notFound)).toBeTruthy();
  });
});

describe("a reset link", () => {
  it("sets a new password with the link's token", async () => {
    vi.mocked(auth.resetPassword).mockResolvedValue({ ok: true, value: undefined });
    await renderAt("/reset-password#the-token");

    fireEvent.change(await screen.findByLabelText(strings.resetPassword.password), {
      target: { value: "a new long password" },
    });
    fireEvent.click(screen.getByRole("button", { name: strings.resetPassword.save }));
    expect(await screen.findByText(strings.resetPassword.saved.title)).toBeTruthy();
    expect(auth.resetPassword).toHaveBeenCalledWith("the-token", "a new long password");
  });

  it("says plainly when the link no longer works", async () => {
    vi.mocked(auth.resetPassword).mockResolvedValue({ ok: false, failure: "wrong" });
    await renderAt("/reset-password#used");

    fireEvent.change(await screen.findByLabelText(strings.resetPassword.password), {
      target: { value: "a new long password" },
    });
    fireEvent.click(screen.getByRole("button", { name: strings.resetPassword.save }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      strings.resetPassword.invalid.title,
    );
  });

  it("with no token, has nothing to reset", async () => {
    await renderAt("/reset-password");
    expect((await screen.findByRole("alert")).textContent).toContain(
      strings.resetPassword.invalid.title,
    );
  });
});

describe("the food providers' settings", () => {
  const t = strings.providerSettings;
  const none = {
    usdaKey: { state: "none", last4: null },
    contact: null,
    updatedAt: null,
  };

  it("saves a USDA key, never shows it, and says which key is saved", async () => {
    let sent: unknown;
    let stored: object = none;
    stubApi({
      "GET /me": ok(alexMe),
      "GET /admin/providers": () => ok(stored),
      "PUT /admin/providers": () => {
        stored = {
          usdaKey: { state: "app", last4: "AbCd" },
          contact: null,
          updatedAt: FIXTURE_TIME,
        };
        return ok(stored);
      },
    });
    const stubbed = globalThis.fetch;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PUT") sent = JSON.parse(String(init.body));
      return stubbed(input, init);
    });
    await renderAt("/more/providers");

    expect(await screen.findByText(t.usda.states.none)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(t.usda.field), {
      target: { value: "InventedKeyForTestsOnly0000AbCd" },
    });
    fireEvent.click(screen.getByRole("button", { name: t.save }));

    expect(await screen.findByText(t.usda.states.app("AbCd"))).toBeTruthy();
    expect(sent).toEqual({ usdaKey: "InventedKeyForTestsOnly0000AbCd" });
    // The box is empty again: the key is not kept on the screen.
    expect((screen.getByLabelText(t.usda.field) as HTMLInputElement).value).toBe("");
    expect(screen.getByRole("button", { name: t.saved })).toBeTruthy();
  });

  it("says so when they cannot be loaded", async () => {
    stubApi({
      "GET /me": ok(alexMe),
      "GET /admin/providers": refusal(500, "internal"),
    });
    await renderAt("/more/providers");
    expect(await screen.findByText(t.problems.loadFailed)).toBeTruthy();
  });

  it("is reached from More by the owner, and not by a member", async () => {
    stubApi({ "GET /me": ok(alexMe) });
    await renderAt("/more");
    expect(await screen.findByRole("link", { name: t.moreRow })).toBeTruthy();
    cleanup();

    const calls = stubApi({ "GET /me": ok(meAs(sam)) });
    const { router } = await renderAt("/more/providers");
    await waitFor(() => expect(router.state.location.pathname).toBe("/more"));
    expect(screen.queryByRole("link", { name: t.moreRow })).toBeNull();
    expect(calls.some((call) => call.includes("/admin/"))).toBe(false);
  });
});
