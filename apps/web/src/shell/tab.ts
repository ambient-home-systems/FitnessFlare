import type { Settings, TabChoice } from "@fitnessflare/schema";
import { useSettings } from "../api/today";
import type { Target } from "../ui/AppLink";

/**
 * Whether Training's tab may be drawn. The owner chose at the design gate
 * (T3.12, 22 Dec 2026) that Training takes Foods' place in the tab bar by
 * default, and that each member may keep Foods instead (feature spec §39).
 * The tab must not lead to an empty place, so it was held off until the
 * Training place was connected at `/training` (T3.13); it is on since.
 */
export const TRAINING_TAB_READY = true;

/** Where Training's tab, and its row under More, lead. */
export const TRAINING_LINK: Target = { to: "/training" };

/** Where Foods' tab, and its row under More, lead. */
export const FOODS_LINK: Target = { to: "/foods" };

/**
 * The tab bar's second place for a member: what they chose, Training if they
 * have not, and Foods while Training's place is not there to lead to. Settings
 * not yet read count as the default: a member who chose Foods sees Training
 * for as long as their settings take to arrive the first time on a phone, and
 * not after, since the settings are kept on the phone.
 */
export function tabOf(
  settings: (Pick<Settings, "tab"> & Partial<Pick<Settings, "food">>) | undefined,
  ready = TRAINING_TAB_READY,
): TabChoice {
  if (!ready) return "foods";
  // A member who does not track food has no Foods to put there.
  if (settings?.food === false) return "training";
  // An answer kept on the phone from before T3.12 has no `tab`.
  return settings?.tab ?? "training";
}

/** The signed-in member's tab bar choice, from their settings. */
export function useTab(profileId: string | undefined): TabChoice {
  const settings = useSettings(profileId ?? "", profileId !== undefined && TRAINING_TAB_READY);
  return tabOf(settings.data?.settings);
}

/**
 * Whether the signed-in member tracks food (T3.12, feature spec §39): false
 * hides food from Today, Log, the tab bar and More, and keeps what was logged.
 * Settings not yet read count as tracking it.
 */
export function useFood(profileId: string | undefined): boolean {
  const settings = useSettings(profileId ?? "", profileId !== undefined);
  return settings.data?.settings.food ?? true;
}
