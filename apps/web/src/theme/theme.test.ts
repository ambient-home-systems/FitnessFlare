import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveTheme, setThemeChoice, startTheme } from "./theme";

function deviceIsDark(dark: boolean) {
  const listeners: (() => void)[] = [];
  const query = {
    matches: dark,
    addEventListener: (_: string, listener: () => void) => listeners.push(listener),
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => query),
  );
  return {
    change(next: boolean) {
      query.matches = next;
      for (const listener of listeners) listener();
    },
  };
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  setThemeChoice("system");
  delete document.documentElement.dataset.theme;
});

describe("the theme", () => {
  it("follows the device's setting by default", () => {
    const device = deviceIsDark(true);
    startTheme();
    expect(document.documentElement.dataset.theme).toBe("dark");

    device.change(false);
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("keeps a forced choice on the device, and stops following the device", () => {
    const device = deviceIsDark(false);
    startTheme();
    setThemeChoice("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem("fitnessflare:theme")).toBe("dark");

    device.change(false);
    expect(document.documentElement.dataset.theme).toBe("dark");

    // A new visit starts with the stored choice.
    startTheme();
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("forgets the choice when set back to the device", () => {
    deviceIsDark(false);
    setThemeChoice("dark");
    setThemeChoice("system");
    expect(window.localStorage.getItem("fitnessflare:theme")).toBeNull();
    expect(resolveTheme("system")).toBe("light");
  });
});
