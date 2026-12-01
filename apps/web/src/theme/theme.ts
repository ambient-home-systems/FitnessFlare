import { useSyncExternalStore } from "react";

/**
 * Light or dark, following the iPhone's own setting (apps/web/DESIGN.md, "The
 * Designed Dark Rule"). The tokens switch on `data-theme` on the root element;
 * no component reads `prefers-color-scheme`. Ported from Recipeflare.
 *
 * The app itself always follows the device. Only the mock harness offers a
 * choice, so that both themes can be reviewed on one phone; a forced choice is
 * kept on the device until "Device" is chosen again.
 */
export type ThemeChoice = "system" | "light" | "dark";
export type Theme = "light" | "dark";

const STORAGE_KEY = "fitnessflare:theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();

let choice: ThemeChoice = "system";

function systemTheme(): Theme {
  return window.matchMedia?.(DARK_QUERY).matches ? "dark" : "light";
}

function readStored(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    // Storage can be unavailable, for example in a private window.
    return "system";
  }
}

export function resolveTheme(value: ThemeChoice): Theme {
  return value === "system" ? systemTheme() : value;
}

function apply(): void {
  document.documentElement.dataset.theme = resolveTheme(choice);
}

/** Sets the theme. "system" follows the device, and is the default. */
export function setThemeChoice(next: ThemeChoice): void {
  choice = next;
  try {
    if (next === "system") {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, next);
    }
  } catch {
    // The choice still applies for this visit.
  }
  apply();
  for (const listener of listeners) {
    listener();
  }
}

/**
 * Call once at startup, before the first render, so the page never flashes
 * the wrong theme: applies the stored choice, and follows the device when on
 * "system".
 */
export function startTheme(): void {
  choice = readStored();
  apply();
  window.matchMedia?.(DARK_QUERY).addEventListener?.("change", () => {
    if (choice === "system") {
      apply();
    }
  });
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => choice,
  );
}
