import { betterAuth } from "better-auth/minimal";
import { authAdapter, type Database } from "../data";
import { authOptions } from "./options";
import type { AuthSettings } from "./settings";

export { AUTH_BASE_PATH } from "./options";
export { readAuthSettings } from "./settings";

/**
 * The sign-in library, built for one request: bindings exist only per
 * request, so there is no instance at module scope. Work the library defers
 * (cleanup, timing-attack padding) is handed to the request's `waitUntil`.
 */
export function createAuth(
  settings: AuthSettings,
  database: Database,
  waitUntil?: (promise: Promise<unknown>) => void,
) {
  return betterAuth({
    ...authOptions(settings, waitUntil ? { waitUntil } : {}),
    database: authAdapter(database),
  });
}

export type Auth = ReturnType<typeof createAuth>;
