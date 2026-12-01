import type { MeResponse } from "@fitnessflare/schema";
import { alexMe } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as auth from "../../api/auth";
import { keys } from "../../api/queries";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, stubApi } from "../../test-utils";

// The sign-in library's client is stood in for, as in the sign-in pages' tests.
vi.mock("../../api/auth", async (actual) => ({
  ...(await actual<typeof import("../../api/auth")>()),
  addPasskey: vi.fn(),
  listPasskeys: vi.fn(),
  startTotp: vi.fn(),
  confirmTotp: vi.fn(),
  stopTotp: vi.fn(),
  signOut: vi.fn(async () => {}),
  passkeysSupported: vi.fn(() => true),
}));

const ok = <T,>(value: T) => ({ ok: true as const, value });
const no = (failure: auth.AuthFailure) => ({ ok: false as const, failure });
const withSignIn = (signIn: Partial<MeResponse["signIn"]>): MeResponse => ({
  ...alexMe,
  signIn: { ...alexMe.signIn, ...signIn },
});

beforeEach(() => {
  vi.mocked(auth.passkeysSupported).mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  markSignedIn();
});

describe("More", () => {
  it("shows who is signed in and how, and signing out forgets everything cached", async () => {
    stubApi({ "GET /me": { status: 200, body: alexMe } });
    const { router, queryClient } = await renderAt("/more");

    expect(
      await screen.findByText(strings.more.signedInAs(alexMe.member.displayName)),
    ).toBeTruthy();
    expect(screen.getByText(alexMe.member.email)).toBeTruthy();
    expect(queryClient.getQueryData(keys.me)).toEqual(alexMe);

    fireEvent.click(screen.getByRole("button", { name: strings.more.signOut }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(auth.signOut).toHaveBeenCalled();
    expect(queryClient.getQueryData(keys.me)).toBeUndefined();
  });
});

describe("Passkeys, under More", () => {
  it("lists the member's passkeys and adds another", async () => {
    stubApi({ "GET /me": { status: 200, body: alexMe } });
    vi.mocked(auth.listPasskeys)
      .mockResolvedValueOnce(
        ok([{ id: "a", name: "iPhone", createdAt: "2026-11-02T12:00:00.000Z" }]),
      )
      .mockResolvedValue(
        ok([
          { id: "a", name: "iPhone", createdAt: "2026-11-02T12:00:00.000Z" },
          { id: "b", name: "iPad", createdAt: "2026-11-03T12:00:00.000Z" },
        ]),
      );
    vi.mocked(auth.addPasskey).mockResolvedValue(ok(undefined));
    await renderAt("/more/passkeys");

    expect(await screen.findByText("iPhone")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: strings.passkeys.addAnother }));
    expect(await screen.findByText("iPad")).toBeTruthy();
  });

  it("reminds a member with only a password", async () => {
    stubApi({
      "GET /me": {
        status: 200,
        body: withSignIn({ passkeys: 0, totp: false, askForSecondFactor: true }),
      },
    });
    vi.mocked(auth.listPasskeys).mockResolvedValue(ok([]));
    await renderAt("/more/passkeys");
    expect(await screen.findByText(strings.passkeys.reminder)).toBeTruthy();
  });

  it("says when the list did not load, and tries again", async () => {
    stubApi({ "GET /me": { status: 200, body: alexMe } });
    vi.mocked(auth.listPasskeys).mockResolvedValue(no("unreachable"));
    await renderAt("/more/passkeys");
    expect(
      await screen.findByText(strings.passkeys.problems.loadFailed, {}, { timeout: 5000 }),
    ).toBeTruthy();
  });
});

describe("the authenticator app, under More", () => {
  const totpUri =
    "otpauth://totp/FitnessFlare:alex%40example.com?secret=ABCDEFGHIJKLMNOP&issuer=FitnessFlare";

  it("checks the password, shows the setup key, turns on with a code, then shows the backup codes", async () => {
    let totp = false;
    stubApi({ "GET /me": () => ({ status: 200, body: withSignIn({ totp }) }) });
    vi.mocked(auth.startTotp)
      .mockResolvedValueOnce(no("wrong"))
      .mockResolvedValue(ok({ totpUri, backupCodes: ["aaaaa-bbbbb"] }));
    vi.mocked(auth.confirmTotp).mockImplementation(async () => {
      totp = true;
      return ok(undefined);
    });
    await renderAt("/more/authenticator");

    const password = await screen.findByLabelText(strings.twoFactor.password.label);
    fireEvent.change(password, { target: { value: "not it" } });
    fireEvent.click(screen.getByRole("button", { name: strings.twoFactor.password.submit }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      strings.twoFactor.problems.wrongPassword,
    );

    fireEvent.click(screen.getByRole("button", { name: strings.twoFactor.password.submit }));
    expect(await screen.findByText("ABCD EFGH IJKL MNOP")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(strings.twoFactor.setup.codeLabel), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: strings.twoFactor.setup.submit }));

    expect(await screen.findByText("aaaaa-bbbbb")).toBeTruthy();
    expect(auth.confirmTotp).toHaveBeenCalledWith("123456");
    fireEvent.click(screen.getByRole("button", { name: strings.twoFactor.backup.saved }));
    expect(await screen.findByText(strings.twoFactor.on.title)).toBeTruthy();
  });

  it("asks for the password again before turning it off, and can keep it on", async () => {
    let totp = true;
    stubApi({ "GET /me": () => ({ status: 200, body: withSignIn({ totp }) }) });
    vi.mocked(auth.stopTotp).mockImplementation(async () => {
      totp = false;
      return ok(undefined);
    });
    await renderAt("/more/authenticator");

    fireEvent.click(await screen.findByRole("button", { name: strings.twoFactor.on.turnOff }));
    expect(screen.getByText(strings.twoFactor.turnOff.intro)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: strings.twoFactor.turnOff.cancel }));
    expect(await screen.findByText(strings.twoFactor.on.title)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: strings.twoFactor.on.turnOff }));
    fireEvent.change(screen.getByLabelText(strings.twoFactor.password.label), {
      target: { value: "the password" },
    });
    fireEvent.click(screen.getByRole("button", { name: strings.twoFactor.turnOff.submit }));
    expect(await screen.findByText(strings.twoFactor.intro)).toBeTruthy();
    expect(auth.stopTotp).toHaveBeenCalledWith("the password");
  });
});
