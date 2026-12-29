import { DEFAULT_SETTINGS } from "@fitnessflare/schema";
import { alexMe } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, stubApi } from "../../test-utils";

// T3.34: the switch in Training settings on real data, on a phone that can
// and one that cannot, and turning it on from the member's press.

const P = `/profiles/${alexMe.member.id}`;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
const a = strings.alerts;
const SUB_ID = "0190a000-0000-7000-8000-0000000005b1";
const PUBLIC_KEY =
  "BEXVThXeHY0FVoxfOXan4RHI4QZ2h5DAlRQQj--mga-_PLMnKFgA9c3016I4SOPxXjAlOJnRUdKz9so-BR9aAqk";
const ENDPOINT = "https://web.push.apple.com/QAbc";
const P256DH = `B${"A".repeat(86)}`;
const AUTH = "A".repeat(22);

const answers = (
  publicKey: string | null,
  extra: Record<string, StubAnswer | (() => StubAnswer)> = {},
) => ({
  "GET /me": ok(alexMe),
  [`GET ${P}/settings`]: ok({ settings: DEFAULT_SETTINGS, version: 0 }),
  [`GET ${P}/push-subscriptions`]: ok({ publicKey, subscriptions: [] }),
  ...extra,
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

/** A phone that can: the installed app, with push and a service worker. */
function installedPhone() {
  let permission: NotificationPermission = "default";
  const subscribe = vi.fn(async () => ({
    toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: P256DH, auth: AUTH } }),
  }));
  vi.stubGlobal("PushManager", class {});
  // A getter, so the permission reads as iOS's does after its question.
  const notification = Object.defineProperties(class {}, {
    permission: { get: () => permission },
    requestPermission: {
      value: vi.fn(async () => {
        permission = "granted";
        return permission;
      }),
    },
  });
  vi.stubGlobal("Notification", notification);
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      getRegistration: async () => ({
        pushManager: { getSubscription: async () => null, subscribe },
      }),
    },
  });
  return { subscribe };
}

describe("alerts on a locked phone in Training settings", () => {
  it("says a phone that cannot show alerts cannot, and keeps the switch off", async () => {
    stubApi(answers(PUBLIC_KEY));
    await renderAt("/training/settings");
    expect(await screen.findByText(a.hint.unsupported)).toBeTruthy();
    expect((screen.getByRole("switch", { name: a.switch }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("says alerts are not set up when the install has no keys", async () => {
    installedPhone();
    stubApi(answers(null));
    await renderAt("/training/settings");
    expect(await screen.findByText(a.hint.notSetUp)).toBeTruthy();
  });

  it("asks iOS from the press, subscribes with the install's key and saves this phone", async () => {
    const { subscribe } = installedPhone();
    // The ID a phone keeps once it has subscribed, so the request's address is known here.
    localStorage.setItem(`fitnessflare.push.${alexMe.member.id}`, SUB_ID);
    let sent: unknown = null;
    stubApi(
      answers(PUBLIC_KEY, {
        [`PUT ${P}/push-subscriptions/${SUB_ID}`]: (({ body }: { body: unknown }) => {
          sent = body;
          return ok({
            subscription: { id: SUB_ID, device: null, createdAt: "2026-12-29T18:00:00.000Z" },
          });
        }) as () => StubAnswer,
      }),
    );
    await renderAt("/training/settings");
    await screen.findByText(a.hint.off);
    fireEvent.click(screen.getByRole("switch", { name: a.switch }));
    expect(await screen.findByText(a.covers)).toBeTruthy();
    expect(Notification.requestPermission).toHaveBeenCalled();
    expect(subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    expect(sent).toEqual({
      endpoint: ENDPOINT,
      keys: { p256dh: P256DH, auth: AUTH },
      device: null,
    });
  });
});
