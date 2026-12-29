import { describe, expect, it, vi } from "vitest";
import { strings } from "../strings";
import { openAppFrom, pushAlert } from "./alerts";

const ID = "0190a000-0000-7000-8000-00000000a1e7";
const body = (value: unknown) => ({ json: () => value });

describe("pushAlert", () => {
  it("words a rest's and a timer's alert from the app's own strings, tagged by its ID", () => {
    expect(pushAlert(body({ kind: "rest", id: ID }))).toEqual({
      title: strings.alerts.push.rest.title,
      options: { body: strings.alerts.push.rest.body, icon: "/icon-192.png", tag: ID },
    });
    expect(pushAlert(body({ kind: "timer", id: ID })).title).toBe(strings.alerts.push.timer.title);
  });

  it("still shows a timer's end for a push it cannot read", () => {
    const unread = pushAlert({
      json: () => {
        throw new SyntaxError("not JSON");
      },
    });
    expect(unread.title).toBe(strings.alerts.push.timer.title);
    expect(unread.options.tag).toBeUndefined();
    expect(pushAlert(null).title).toBe(strings.alerts.push.timer.title);
  });
});

describe("openAppFrom", () => {
  it("brings the app's window forward, or opens the app when none is open", async () => {
    const focus = vi.fn(async () => undefined);
    const openWindow = vi.fn(async () => null);
    const withWindow = {
      matchAll: async () => [{ url: "https://app.example.com/today", focus }],
      openWindow,
    } as unknown as Clients;
    await openAppFrom(withWindow, "https://app.example.com");
    expect(focus).toHaveBeenCalled();
    expect(openWindow).not.toHaveBeenCalled();

    const none = { matchAll: async () => [], openWindow } as unknown as Clients;
    await openAppFrom(none, "https://app.example.com");
    expect(openWindow).toHaveBeenCalledWith("/");
  });
});
