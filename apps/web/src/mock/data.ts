import { alexMe, FIXTURE_TIME } from "@fitnessflare/schema/fixtures";
import type { PasskeySummary } from "../pages/account/PasskeysScreen";
import type { Place } from "../shell/nav";
import type { Target } from "../ui/AppLink";

/**
 * Invented sign-in details for the mock screens, beside the shared fixtures.
 * None of it is a real key or code: the setup key spells out text, and the
 * backup codes were typed by hand.
 */
export const mockPasskeys: PasskeySummary[] = [
  { id: "mock-passkey-1", name: "iPhone", createdAt: FIXTURE_TIME },
];

export const mockTotpUri =
  "otpauth://totp/FitnessFlare:alex%40example.com?secret=JBSWY3DPEHPK3PXPMFRGGZDFMZTWQ2LK&issuer=FitnessFlare";

export const mockBackupCodes = [
  "k7q2m-9xr4t",
  "p3w8d-c6n2h",
  "f9t4v-m2k7s",
  "b5r8j-w3q6e",
  "h2n7c-t9d4x",
  "s6m3p-k8f2w",
  "x4d9q-r7b5n",
  "e8k2t-v5h3m",
  "w3f6s-n9c2r",
  "m7b4x-q2t8k",
];

export const me = alexMe;
export const ownProfile = alexMe.profiles[0] as (typeof alexMe.profiles)[number];

/** Where the tab bar leads in the harness: the same place in the shell mock, keeping the state. */
export function shellLinks(search: Record<string, string>): Record<Place, Target> {
  const at = (place: Place): Target => ({ to: `/mock/shell/${place}`, search });
  return {
    today: at("today"),
    foods: at("foods"),
    log: at("log"),
    goals: at("goals"),
    more: at("more"),
  };
}
