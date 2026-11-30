import { createMiddleware } from "hono/factory";
import { memberForSignIn, systemScope } from "../data";
import { errorBody } from "../http";
import { devProvider } from "./dev";
import { type Auth, authFor } from "./index";
import { sessionProvider } from "./session";
import { type AppEnv, AuthError, type IdentityProvider, notSignedIn } from "./types";

/**
 * The one place identity is read (implementation plan §5.2). Asks each
 * provider in turn who is making the request; the first to recognise it
 * decides, and one that recognises it but finds it wrong refuses it. The
 * answer becomes a member, made on a first request if the sign-in may have
 * one, and the actor goes on the request context. No answer is a 401.
 *
 * The order is fixed: the session cookie first, then the dev provider, which
 * switches itself on for localhost only.
 */
export const requireActor = createMiddleware<AppEnv>(async (c, next) => {
  let library: Auth | null | undefined;
  const auth = () => {
    if (library === undefined) library = authFor(c)?.auth ?? null;
    return library;
  };
  const providers: IdentityProvider[] = [sessionProvider(auth), devProvider];

  try {
    for (const provider of providers) {
      const identity = await provider.identify(c.req.raw, c.env);
      if (identity === null) continue;

      const member = await memberForSignIn(systemScope(c.env.database, "sign-in"), identity);
      if (member === null) {
        throw new AuthError(403, "not_a_member", "This sign-in is not a member of the household");
      }
      if (member.status !== "active") {
        throw new AuthError(403, "member_disabled", "This member can no longer sign in");
      }
      for (const cookie of identity.setCookies ?? []) {
        c.header("set-cookie", cookie, { append: true });
      }
      c.set("actor", {
        member,
        method: identity.method,
        authUserId: identity.authUserId,
        limit: identity.limit ?? "full",
      });
      return next();
    }
    throw notSignedIn();
  } catch (error) {
    if (error instanceof AuthError) return c.json(error.body(), error.status);
    throw error;
  }
});

const READS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Content types a page on another site cannot send without asking first. */
function isScriptOnlyBody(contentType: string | undefined): boolean {
  const type = (contentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  return (
    type === "application/json" ||
    type === "application/octet-stream" ||
    type.startsWith("image/") ||
    type === "application/pdf"
  );
}

/**
 * Refuses a write that another site could have made the browser send, as in
 * Recipeflare (§5.4). The session cookie is `SameSite=Lax`, but a form on
 * another site must not be able to ride it in any browser.
 *
 * A write gets through if the browser says it came from this origin, or if
 * its body is a kind that a cross-site form cannot send.
 */
export const sameOriginWrites = createMiddleware<AppEnv>(async (c, next) => {
  if (
    READS.has(c.req.method) ||
    c.req.header("Sec-Fetch-Site") === "same-origin" ||
    isScriptOnlyBody(c.req.header("Content-Type"))
  ) {
    return next();
  }
  return c.json(errorBody("cross_site_request", "This request did not come from the app"), 403);
});

/**
 * Counts sign-in attempts by client address with the Rate Limiting binding,
 * in front of the sign-in library's own limiter (§5.4). Every write under
 * `/api/v1/auth` counts, and every invitation lookup. Cloudflare sets
 * `cf-connecting-ip` itself. The count is per location and approximate, as the
 * binding's documentation says: it slows guessing, it is not a strict cap.
 */
export const signInRateLimit = createMiddleware<AppEnv>(async (c, next) => {
  if (c.req.method !== "POST" && !c.req.path.startsWith("/api/v1/invitations/")) return next();
  const key = c.req.header("cf-connecting-ip") ?? "unknown";
  const { success } = await c.env.AUTH_RATE_LIMIT.limit({ key });
  if (!success) {
    return c.json(errorBody("rate_limited", "Too many attempts. Wait a minute and try again"), 429);
  }
  return next();
});

/** Lets the owner and admins through; everyone else gets 403. */
export const adminOnly = createMiddleware<AppEnv>(async (c, next) => {
  const { role } = c.get("actor").member;
  if (role !== "owner" && role !== "admin") {
    return c.json(errorBody("forbidden", "Only the owner and admins can do this"), 403);
  }
  return next();
});
