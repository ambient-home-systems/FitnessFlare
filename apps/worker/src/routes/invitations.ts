import { InvitationLookupRequest, type InvitationLookupResponse } from "@fitnessflare/schema";
import { Hono } from "hono";
import { isTokenShaped, tokenHash } from "../auth/tokens";
import type { AppEnv } from "../auth/types";
import { openInvitationByTokenHash, systemScope } from "../data";
import { jsonBody, notFound } from "../http";

/**
 * `POST /api/v1/invitations/lookup`, with no sign-in: the address an open,
 * unexpired invitation is for, so the accept-invitation screen can show it.
 * The token is in the body, never the path, so it stays out of request logs
 * (the T0.13 review, issue #25). Anything else answers 404. Lookups count
 * against the sign-in rate limit.
 */
export const invitationLookupRoutes = new Hono<AppEnv>().post(
  "/lookup",
  jsonBody(InvitationLookupRequest),
  async (c) => {
    const { token } = c.req.valid("json");
    if (!isTokenShaped(token)) return notFound(c);
    const invitation = await openInvitationByTokenHash(
      systemScope(c.env.database, "invitation lookup, before sign-up"),
      await tokenHash(token),
    );
    if (invitation === null) return notFound(c);
    const body: InvitationLookupResponse = {
      email: invitation.email,
      expiresAt: invitation.expiresAt,
    };
    return c.json(body);
  },
);
