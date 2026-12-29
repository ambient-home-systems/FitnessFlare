import { afterEach, describe, expect, it } from "vitest";
import { answerOffer, offerAnswered, pushSupport } from "./alerts";

const ALEX = "0190a000-0000-7000-8000-00000000a1e1";

afterEach(() => localStorage.clear());

function env(userAgent: string, opts: { standalone?: boolean; push?: boolean } = {}) {
  const win = {
    matchMedia: () => ({ matches: opts.standalone === true }),
    ...(opts.push ? { PushManager: class {}, Notification: class {} } : {}),
  };
  const nav = { userAgent, maxTouchPoints: 5, serviceWorker: {} };
  return { window: win, navigator: nav } as unknown as Parameters<typeof pushSupport>[0];
}

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15";

describe("pushSupport", () => {
  it("sends an iPhone in Safari to the Home Screen, and takes the installed app", () => {
    expect(pushSupport(env(IPHONE, { push: false }))).toBe("notInstalled");
    expect(pushSupport(env(IPHONE, { standalone: true, push: true }))).toBe("ok");
  });

  it("says a browser with no push cannot", () => {
    expect(pushSupport(env("Mozilla/5.0 (X11; Linux x86_64)", { push: false }))).toBe(
      "unsupported",
    );
    expect(pushSupport(env("Mozilla/5.0 (X11; Linux x86_64)", { push: true }))).toBe("ok");
  });
});

describe("the one-time offer", () => {
  it("is answered once a member presses either button, on this phone and for them alone", () => {
    expect(offerAnswered(localStorage, ALEX)).toBe(false);
    answerOffer(localStorage, ALEX);
    expect(offerAnswered(localStorage, ALEX)).toBe(true);
    expect(offerAnswered(localStorage, "someone-else")).toBe(false);
  });
});
