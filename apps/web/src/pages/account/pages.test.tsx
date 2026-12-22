import { DEFAULT_SETTINGS, type MeResponse, type PutWorkoutRequest } from "@fitnessflare/schema";
import { alexMe, robin } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as auth from "../../api/auth";
import { keys } from "../../api/queries";
import { markSignedIn } from "../../api/session";
import { memoryWorkoutBackend, setWorkoutStore, WorkoutStore } from "../../api/workoutStore";
import { draftWorkout, memoryServer } from "../../api/workoutTesting";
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
  signOut: vi.fn(async () => "ended" as const),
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
  window.localStorage.clear();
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

describe("More's Foods and Food and training rows (T3.12)", () => {
  const settingsAt = `GET /profiles/${alexMe.member.id}/settings`;

  it("has a Foods row while Training is in the tab bar", async () => {
    stubApi({
      "GET /me": { status: 200, body: alexMe },
      [settingsAt]: { status: 200, body: { settings: DEFAULT_SETTINGS, version: 0 } },
    });
    await renderAt("/more");
    const row = await screen.findByRole("link", {
      name: new RegExp(strings.settings.foodAndTraining.title),
    });
    await waitFor(() =>
      expect(row.textContent).toContain(strings.settings.foodAndTraining.rowValue.training),
    );
    expect(
      screen.getByRole("link", { name: new RegExp(`^${strings.shell.places.foods}`) }),
    ).toBeTruthy();
  });

  it("has no Foods row for a member who does not track food", async () => {
    stubApi({
      "GET /me": { status: 200, body: alexMe },
      [settingsAt]: {
        status: 200,
        body: { settings: { ...DEFAULT_SETTINGS, food: false }, version: 0 },
      },
    });
    await renderAt("/more");
    const row = await screen.findByRole("link", {
      name: new RegExp(strings.settings.foodAndTraining.title),
    });
    await waitFor(() =>
      expect(row.textContent).toContain(strings.settings.foodAndTraining.rowValue.noFood),
    );
    expect(
      screen.queryByRole("link", { name: new RegExp(`^${strings.shell.places.foods}`) }),
    ).toBeNull();
  });
});

describe("signing out with no connection (T1.23)", () => {
  it("leaves the member signed in, with everything cached, and says why", async () => {
    vi.mocked(auth.signOut).mockResolvedValueOnce("offline");
    stubApi({ "GET /me": { status: 200, body: alexMe } });
    const { router, queryClient } = await renderAt("/more");

    fireEvent.click(await screen.findByRole("button", { name: strings.more.signOut }));
    expect(await screen.findByText(strings.more.signOutOffline)).toBeTruthy();
    expect(router.state.location.pathname).toBe("/more");
    expect(queryClient.getQueryData(keys.me)).toEqual(alexMe);
  });
});

describe("signing out with workouts waiting (T3.8, feature spec §53.5)", () => {
  afterEach(() => setWorkoutStore(null));

  it("sends them first, asks about those it could not, and removes none", async () => {
    const store = new WorkoutStore(memoryWorkoutBackend());
    setWorkoutStore(store);
    const draft = draftWorkout(2);
    await store.start(alexMe.member.id, draft);
    // The server cannot be reached for the workout.
    stubApi({ "GET /me": { status: 200, body: alexMe } });
    const { router } = await renderAt("/more");

    fireEvent.click(await screen.findByRole("button", { name: strings.more.signOut }));
    expect(await screen.findByText(strings.more.signOutWaiting.body(1))).toBeTruthy();
    expect(auth.signOut).not.toHaveBeenCalled();

    // "Stay signed in" changes nothing.
    fireEvent.click(screen.getByRole("button", { name: strings.more.signOutWaiting.no }));
    expect(router.state.location.pathname).toBe("/more");
    expect(screen.getByRole("button", { name: strings.more.signOut })).toBeTruthy();

    // Asked again, "Sign out anyway" signs out, and the workout stays on the phone.
    fireEvent.click(screen.getByRole("button", { name: strings.more.signOut }));
    fireEvent.click(await screen.findByRole("button", { name: strings.more.signOutWaiting.yes }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(auth.signOut).toHaveBeenCalled();
    expect(await store.list(alexMe.member.id)).toHaveLength(1);
  });

  it("signs out without asking once they have been sent", async () => {
    const store = new WorkoutStore(memoryWorkoutBackend());
    setWorkoutStore(store);
    const draft = draftWorkout(1);
    await store.start(alexMe.member.id, draft);
    const server = memoryServer();
    stubApi({
      "GET /me": { status: 200, body: alexMe },
      [`PUT /profiles/${alexMe.member.id}/workouts/${draft.workout.id}`]: ({ body }) => ({
        status: 200,
        body: server.put(body as PutWorkoutRequest),
      }),
    });
    const { router } = await renderAt("/more");
    fireEvent.click(await screen.findByRole("button", { name: strings.more.signOut }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(server.writes).toBeGreaterThan(0);
    expect(screen.queryByText(strings.more.signOutWaiting.title)).toBeNull();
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

describe("Password resets (T0.20)", () => {
  const robinsLink = {
    id: "00000000-0000-7000-8000-510000000002",
    madeBy: robin.displayName,
    madeAt: "2026-11-02T09:41:00.000Z",
  };
  const olderLink = {
    id: "00000000-0000-7000-8000-510000000001",
    madeBy: null,
    madeAt: "2026-10-20T18:05:00.000Z",
  };
  const band = (maker: string | null) =>
    strings.passwordResets.band(maker, maker === null ? "20 Oct 2026" : "2 Nov 2026");
  const withResets = (passwordResets: MeResponse["passwordResets"]): MeResponse => ({
    ...alexMe,
    passwordResets,
  });

  it("shows no band and counts none when nobody has made a link", async () => {
    stubApi({ "GET /me": { status: 200, body: withResets([]) } });
    await renderAt("/more");

    expect(await screen.findByText(strings.more.passwordResets)).toBeTruthy();
    expect(screen.getByText(strings.more.resetCount(0))).toBeTruthy();
    expect(screen.queryByRole("link", { name: strings.passwordResets.review })).toBeNull();
  });

  it("names the newest link on every screen until Got it, which hides it on this phone only", async () => {
    stubApi({ "GET /me": { status: 200, body: withResets([robinsLink, olderLink]) } });
    const { router } = await renderAt("/today");

    expect(await screen.findByText(band(robin.displayName))).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: strings.passwordResets.review }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/more/password-resets"));
    const list = await screen.findByRole("list", { name: strings.passwordResets.listTitle });
    expect(list.textContent).toContain(strings.passwordResets.madeBy(robin.displayName));
    expect(list.textContent).toContain(strings.passwordResets.madeBy(null));

    fireEvent.click(screen.getByRole("button", { name: strings.passwordResets.seen }));
    await waitFor(() => expect(screen.queryByText(band(robin.displayName))).toBeNull());
    expect(screen.getByText(strings.passwordResets.seenDone)).toBeTruthy();
    // The list stays.
    expect(
      within(screen.getByRole("list", { name: strings.passwordResets.listTitle })).getAllByRole(
        "listitem",
      ),
    ).toHaveLength(2);
    expect(window.localStorage.getItem(`fitnessflare:reset-seen:${alexMe.member.id}`)).toBe(
      robinsLink.id,
    );
  });

  it("stays hidden once Got it was pressed, and comes back for a newer link", async () => {
    window.localStorage.setItem(`fitnessflare:reset-seen:${alexMe.member.id}`, olderLink.id);
    stubApi({ "GET /me": { status: 200, body: withResets([olderLink]) } });
    await renderAt("/more");
    expect(await screen.findByText(strings.more.resetCount(1))).toBeTruthy();
    expect(screen.queryByText(band(null))).toBeNull();
    cleanup();

    stubApi({ "GET /me": { status: 200, body: withResets([robinsLink, olderLink]) } });
    await renderAt("/more");
    expect(await screen.findByText(band(robin.displayName))).toBeTruthy();
  });

  it("keeps Got it per member, so one member's never hides another's band", async () => {
    window.localStorage.setItem("fitnessflare:reset-seen:someone-else", robinsLink.id);
    stubApi({ "GET /me": { status: 200, body: withResets([robinsLink]) } });
    await renderAt("/today");

    expect(await screen.findByText(band(robin.displayName))).toBeTruthy();
  });
});
