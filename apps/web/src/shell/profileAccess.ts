import type { Permission, ProfileSummary } from "@fitnessflare/schema";

/**
 * What the member may do in a profile they have open, as the shell shows it:
 * their own; someone else's they can log in; or someone else's to read only.
 * Each screen still checks the one permission its own writes need (Today, for
 * example, needs `diary`); the shell only says whether anything can be written.
 */
export type ProfileAccess = "own" | "can-log" | "read-only";

/** The permissions that let a member write in someone else's profile (implementation plan §4.2). */
const WRITE_PERMISSIONS: readonly Permission[] = ["diary", "checkin", "medications", "symptoms"];

export function profileAccess(profile: ProfileSummary): ProfileAccess {
  if (profile.own) {
    return "own";
  }
  return profile.permissions.some((permission) => WRITE_PERMISSIONS.includes(permission))
    ? "can-log"
    : "read-only";
}
