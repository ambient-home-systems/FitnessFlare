import { alexMe, jordanInvitation } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as auth from "../../api/auth";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, stubApi } from "../../test-utils";

// The sign-in library's client is stood in for: these tests are about what
// each page does with its answers. The end-to-end run uses the real one.
vi.mock("../../api/auth", async (actual) => ({
  ...(await actual<typeof import("../../api/auth")>()),
  signInWithPasskey: vi.fn(),
  signInWithPassword: vi.fn(),
  verifySignInCode: vi.fn(),
  signUp: vi.fn(),
  addPasskey: vi.fn(),
  signOut: vi.fn(async () => {}),
  passkeysSupported: vi.fn(() => true),
}));

const ok = <T,>(value: T) => ({ ok: true as const, value });
const no = (failure: auth.AuthFailure) => ({ ok: false as const, failure });
const me = { status: 200, body: alexMe };
const notInstalled = { status: 200, body: { firstRun: false } };

beforeEach(() => {
  vi.mocked(auth.passkeysSupported).mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  markSignedIn();
});

describe("signing in", () => {
  it("with a passkey, asks /me and goes to Today", async () => {
    const calls = stubApi({ "GET /install": notInstalled, "GET /me": me });
    vi.mocked(auth.signInWithPasskey).mockResolvedValue(ok(undefined));
    const { router } = await renderAt("/sign-in");

    fireEvent.click(await screen.findByRole("button", { name: strings.signIn.passkey }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/today"));
    expect(calls).toContain("GET /me");
  });

  it("with a password, asks for the app's code when the account has one", async () => {
    stubApi({ "GET /install": notInstalled, "GET /me": me });
    vi.mocked(auth.signInWithPassword).mockResolvedValue(ok({ needsCode: true }));
    vi.mocked(auth.verifySignInCode).mockResolvedValueOnce(no("wrong"));
    const { router } = await renderAt("/sign-in");

    fireEvent.change(await screen.findByLabelText("Email"), {
      target: { value: "alex@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a password" } });
    fireEvent.click(screen.getByRole("button", { name: strings.signIn.submit }));
    expect(auth.signInWithPassword).toHaveBeenCalledWith("alex@example.com", "a password");

    fireEvent.change(await screen.findByLabelText(strings.signIn.code.label), {
      target: { value: "000000" },
    });
    fireEvent.click(screen.getByRole("button", { name: strings.signIn.code.submit }));
    expect((await screen.findByRole("alert")).textContent).toBe(strings.signIn.problems.wrongCode);

    vi.mocked(auth.verifySignInCode).mockResolvedValueOnce(ok(undefined));
    fireEvent.click(screen.getByRole("button", { name: strings.signIn.code.submit }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/today"));
    expect(auth.verifySignInCode).toHaveBeenLastCalledWith("000000", "app");
  });

  it.each([
    ["wrong", strings.signIn.problems.wrongPassword],
    ["rateLimited", strings.signIn.problems.rateLimited],
    ["forbidden", strings.signIn.problems.notAllowed],
    ["unreachable", strings.signIn.problems.unavailable],
  ] as const)("says what a %s refusal means", async (failure, words) => {
    stubApi({ "GET /install": notInstalled });
    vi.mocked(auth.signInWithPassword).mockResolvedValue(no(failure));
    await renderAt("/sign-in");

    fireEvent.change(await screen.findByLabelText("Email"), {
      target: { value: "alex@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a password" } });
    fireEvent.click(screen.getByRole("button", { name: strings.signIn.submit }));
    expect((await screen.findByRole("alert")).textContent).toBe(words);
  });

  it("signs out again a sign-in with no member behind it", async () => {
    stubApi({
      "GET /install": notInstalled,
      "GET /me": { status: 403, body: { error: { code: "not_a_member", message: "No" } } },
    });
    vi.mocked(auth.signInWithPasskey).mockResolvedValue(ok(undefined));
    const { router } = await renderAt("/sign-in");

    fireEvent.click(await screen.findByRole("button", { name: strings.signIn.passkey }));
    expect((await screen.findByRole("alert")).textContent).toBe(strings.signIn.problems.notAllowed);
    expect(auth.signOut).toHaveBeenCalled();
    expect(router.state.location.pathname).toBe("/sign-in");
  });
});

describe("accepting an invitation", () => {
  const token = "t".repeat(43);

  it("looks the link's token up, signs up with it, and asks for a passkey", async () => {
    const calls = stubApi({
      "POST /invitations/lookup": { status: 200, body: jordanInvitation },
      "GET /me": me,
    });
    vi.mocked(auth.signUp).mockResolvedValue(ok(undefined));
    const { router } = await renderAt(`/invitation#${token}`);

    expect(await screen.findByText(strings.invitation.intro(jordanInvitation.email))).toBeTruthy();
    fireEvent.change(screen.getByLabelText(strings.invitation.name), {
      target: { value: "Jordan" },
    });
    fireEvent.change(screen.getByLabelText(strings.invitation.password), {
      target: { value: "long enough" },
    });
    fireEvent.click(screen.getByRole("button", { name: strings.invitation.create }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/welcome/passkey"));
    expect(auth.signUp).toHaveBeenCalledWith(
      { name: "Jordan", email: jordanInvitation.email, password: "long enough" },
      token,
    );
    // The member is made by the first request after signing up.
    expect(calls).toContain("GET /me");
  });

  it("says plainly when the link names no open invitation", async () => {
    stubApi({});
    await renderAt(`/invitation#${token}`);
    expect((await screen.findByRole("alert")).textContent).toContain(
      strings.invitation.invalid.title,
    );
  });

  it("says the link stopped working if the sign-up is refused", async () => {
    stubApi({ "POST /invitations/lookup": { status: 200, body: jordanInvitation } });
    vi.mocked(auth.signUp).mockResolvedValue(no("forbidden"));
    await renderAt(`/invitation#${token}`);

    fireEvent.change(await screen.findByLabelText(strings.invitation.name), {
      target: { value: "Jordan" },
    });
    fireEvent.change(screen.getByLabelText(strings.invitation.password), {
      target: { value: "long enough" },
    });
    fireEvent.click(screen.getByRole("button", { name: strings.invitation.create }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      strings.invitation.invalid.title,
    );
  });

  it("with no link, has nothing to accept once anyone has signed up", async () => {
    stubApi({ "GET /install": notInstalled });
    await renderAt("/invitation");
    expect((await screen.findByRole("alert")).textContent).toContain(
      strings.invitation.invalid.title,
    );
  });
});

describe("the passkey prompt after signing up", () => {
  it("adds a passkey named for the device, then goes on to the first-run profile", async () => {
    stubApi({ "GET /me": me });
    vi.mocked(auth.addPasskey).mockResolvedValue(ok(undefined));
    const { router } = await renderAt("/welcome/passkey");

    fireEvent.click(await screen.findByRole("button", { name: strings.passkeys.add }));
    expect(await screen.findByText(strings.passkeys.added.title)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: strings.passkeys.continue }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/welcome/profile"));
  });

  it("can be put off, and says when the sheet was closed", async () => {
    stubApi({ "GET /me": me });
    vi.mocked(auth.addPasskey).mockResolvedValue(no("cancelled"));
    const { router } = await renderAt("/welcome/passkey");

    fireEvent.click(await screen.findByRole("button", { name: strings.passkeys.add }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      strings.passkeys.problems.cancelled,
    );
    fireEvent.click(screen.getByRole("button", { name: strings.passkeys.notNow }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/welcome/profile"));
  });

  it("says when the browser cannot make passkeys", async () => {
    vi.mocked(auth.passkeysSupported).mockReturnValue(false);
    await renderAt("/welcome/passkey");
    expect((await screen.findByRole("alert")).textContent).toBe(
      strings.passkeys.problems.unsupported,
    );
  });
});
