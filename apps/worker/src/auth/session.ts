import type { Auth } from "./index";
import { AuthError, type IdentityProvider, notConfigured } from "./types";

/** The library's session cookie, with or without the `__Secure-` prefix it uses on https. */
const SESSION_COOKIE = /(?:^|;)\s*(?:__Secure-)?better-auth\.session_token=/;

/**
 * The sign-in library's session cookie. A request that carries one is this
 * provider's: if the session is not valid it is refused with 401, and no
 * other provider is asked. A request without one is left to the next.
 *
 * When the library extends the session (once a day while in use) it sends a
 * new cookie; that is passed on with the answer, so the browser's copy lasts
 * as long as the session does.
 */
export function sessionProvider(auth: () => Auth | null): IdentityProvider {
  return {
    name: "session",
    async identify(request) {
      if (!SESSION_COOKIE.test(request.headers.get("cookie") ?? "")) return null;
      const library = auth();
      if (library === null) throw notConfigured();

      const { headers, response } = await library.api.getSession({
        headers: request.headers,
        returnHeaders: true,
      });
      if (!response) {
        throw new AuthError(401, "session_invalid", "Your session has ended. Sign in again");
      }
      const { user } = response;
      return {
        method: "session",
        authUserId: user.id,
        email: user.email,
        displayName: user.name,
        userCreatedAt: new Date(user.createdAt).toISOString(),
        setCookies: headers.getSetCookie(),
      };
    },
  };
}
