import type { ErrorBody, Member } from "@fitnessflare/schema";
import type { AppBindings, CredentialLimit, Scope, SignInIdentity } from "../data";

/**
 * Settings only local development uses. Never part of wrangler.jsonc, so the
 * generated `Env` may lack them; they live in `.dev.vars`.
 */
export type DevSettings = {
  /** `dev` turns the dev provider on, on localhost only. */
  AUTH_MODE?: string;
  /** Who the dev provider signs in. */
  DEV_MEMBER_EMAIL?: string;
  /** `read-only` signs the dev member in with a read-only credential, to try the read-only view. */
  DEV_CREDENTIAL?: string;
};

/** How a request proved who is making it. API keys (Phase 4) and MCP tokens (Phase 6) join this. */
export type SignInMethod = "session" | "dev";

/**
 * Who is making this request (implementation plan §4.1). Set by the sign-in
 * middleware; route handlers read identity from here only, never from
 * cookies, headers or tokens. It never changes during a request: opening
 * someone else's profile changes the scope, not the actor.
 */
export type Actor = {
  readonly member: Member;
  readonly method: SignInMethod;
  /** The sign-in library's user, or null for the dev provider. */
  readonly authUserId: string | null;
  /** What the credential allows. A session is `full`; an API key may be `readOnly` (Phase 4). */
  readonly limit: CredentialLimit;
};

export type AppEnv = {
  Bindings: AppBindings & DevSettings;
  Variables: {
    /** The signed-in member. Present on every route behind `requireActor`. */
    actor: Actor;
    /** The opened profile. Present on every route under `/profiles/:profileId`. */
    scope: Scope;
  };
};

/** Who a provider says is asking, and any cookie it wants set on the answer. */
export type Identity = SignInIdentity & {
  readonly method: SignInMethod;
  /** What the credential allows; `full` when left out. */
  readonly limit?: CredentialLimit;
  readonly setCookies?: readonly string[];
};

/**
 * One way of signing in (§5.2). It looks at the request and answers with an
 * identity; with null when the request is not its kind, so the next provider
 * is asked; or by throwing an `AuthError` when the request is its kind and is
 * wrong. A refusal never falls through to another provider.
 */
export type IdentityProvider = {
  readonly name: string;
  identify(request: Request, env: AppEnv["Bindings"]): Promise<Identity | null>;
};

type AuthStatus = 401 | 403 | 503;

/** A refusal, carried to the middleware, which answers it with the shared error body. */
export class AuthError extends Error {
  readonly status: AuthStatus;
  readonly code: string;

  constructor(status: AuthStatus, code: string, message: string) {
    super(message);
    this.name = "AuthError";
    this.status = status;
    this.code = code;
  }

  body(): ErrorBody {
    return { error: { code: this.code, message: this.message } };
  }
}

export const notSignedIn = () => new AuthError(401, "unauthenticated", "Sign in to continue");

export const notConfigured = () =>
  new AuthError(503, "auth_not_configured", "Sign-in is not set up");
