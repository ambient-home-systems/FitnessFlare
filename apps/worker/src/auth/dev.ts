import type { IdentityProvider } from "./types";

/** `localhost`, a name under it, `127.x.x.x` or `::1`. */
export function isLoopback(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "[::1]" ||
    /^127(\.\d{1,3}){3}$/.test(host)
  );
}

/** "ada.lovelace@example.com" becomes "Ada Lovelace". From Recipeflare. */
export function displayNameFor(email: string): string {
  const local = email.split("@")[0] ?? "";
  const words = local
    .split("+")[0]
    ?.split(/[._-]+/)
    .filter((word) => word !== "")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1));
  return words && words.length > 0 ? words.join(" ") : email;
}

/**
 * Local development without signing in: signs in the person named by
 * `DEV_MEMBER_EMAIL` in `.dev.vars` (implementation plan §5.5). With
 * `DEV_CREDENTIAL=read-only` the credential is read-only, as an API key may be
 * from Phase 4, so the read-only view can be tried locally and tested.
 *
 * It answers only when `AUTH_MODE` is `dev` and the request was made to this
 * machine, so a deploy that carries the variable by mistake still refuses.
 * Cloudflare routes a deployed Worker by hostname, so a request from outside
 * cannot arrive with a loopback one. Off localhost it stays silent and the
 * request is unauthenticated, like any other without a session.
 */
export const devProvider: IdentityProvider = {
  name: "dev",
  async identify(request, env) {
    if (env.AUTH_MODE !== "dev") return null;
    if (!isLoopback(new URL(request.url).hostname)) return null;
    const email = (env.DEV_MEMBER_EMAIL ?? "").trim().toLowerCase();
    if (email === "") return null;
    return {
      method: "dev",
      authUserId: null,
      email,
      displayName: displayNameFor(email),
      userCreatedAt: null,
      limit: env.DEV_CREDENTIAL === "read-only" ? "readOnly" : "full",
    };
  },
};
