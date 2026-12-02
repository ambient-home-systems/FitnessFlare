import { alexMe } from "@fitnessflare/schema/fixtures";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { signOut } from "./api/auth";
import { markSignedIn } from "./api/session";
import { strings } from "./strings";
import { renderAt, stubApi } from "./test-utils";

// The sign-in library's client makes its own requests; signing out is stood in for here.
vi.mock("./api/auth", async (actual) => ({
  ...(await actual<typeof import("./api/auth")>()),
  signOut: vi.fn(async () => {}),
}));

afterEach(() => {
  cleanup();
  markSignedIn();
});

const signedOut = { status: 401, body: { error: { code: "unauthenticated", message: "No" } } };

describe("the app", () => {
  it("sends someone not signed in from its address to the sign-in screen", async () => {
    stubApi({ "GET /me": signedOut, "GET /install": { status: 200, body: { firstRun: false } } });
    const { router } = await renderAt("/");

    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(
      strings.signIn.title,
    );
    // Nothing in the app links to the mock harness.
    expect(document.querySelector('a[href^="/mock"]')).toBeNull();
  });

  it("offers the owner's sign-up in place of signing in on an empty install", async () => {
    stubApi({ "GET /install": { status: 200, body: { firstRun: true } } });
    const { router } = await renderAt("/sign-in");

    await waitFor(() => expect(router.state.location.pathname).toBe("/invitation"));
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(
      strings.invitation.firstRunTitle,
    );
  });

  it("shows a signed-in member Today, in the shell, with their initial", async () => {
    stubApi({ "GET /me": { status: 200, body: alexMe } });
    await renderAt("/");

    // The day does not answer here, so Today says so.
    expect(await screen.findByText(strings.today.loadFailed.title)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(strings.shell.places.today);
    expect(
      screen.getByRole("link", { name: strings.shell.account(alexMe.member.displayName) }),
    ).toBeTruthy();
    expect(document.querySelector('a[href^="/mock"]')).toBeNull();
  });

  it("says when /me did not arrive, and offers to try again", async () => {
    stubApi({ "GET /me": { status: 500, body: { error: { code: "x", message: "x" } } } });
    await renderAt("/goals");

    expect(await screen.findByText(strings.shell.loadFailed.title)).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.common.tryAgain })).toBeTruthy();
  });

  it("signs out a sign-in with no member behind it, and says why", async () => {
    stubApi({
      "GET /me": { status: 403, body: { error: { code: "not_a_member", message: "No" } } },
      "GET /install": { status: 200, body: { firstRun: false } },
    });
    const { router } = await renderAt("/today");

    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(signOut).toHaveBeenCalled();
    expect((await screen.findByRole("alert")).textContent).toBe(strings.signIn.problems.notAllowed);
  });

  it("says so at an address it does not know", async () => {
    await renderAt("/nowhere");

    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(
      strings.app.notFound.title,
    );
  });
});
