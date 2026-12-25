import {
  CreateInvitationRequest,
  type CreateInvitationResponse,
  type InvitationsResponse,
  type MapSettingsResponse,
  type MemberResponse,
  type MemberRole,
  type MembersResponse,
  type ProviderSettingsResponse,
  PutMapSettingsRequest,
  PutProviderSettingsRequest,
  PutWeatherSettingsRequest,
  RenameSavedMappingRequest,
  type ResetLinkResponse,
  SavedMapping,
  type SavedMappingsResponse,
  UpdateMemberRequest,
  type WeatherSettingsResponse,
} from "@fitnessflare/schema";
import { type Context, Hono } from "hono";
import { authFor, RESET_LINK_SECONDS } from "../auth";
import { adminOnly } from "../auth/middleware";
import { readAuthSettings } from "../auth/settings";
import { invitationToken, tokenHash } from "../auth/tokens";
import type { AppEnv } from "../auth/types";
import {
  adminScope,
  createInvitation,
  deleteOpenInvitation,
  deleteSavedMapping,
  getMember,
  listMembers,
  listOpenInvitations,
  listSavedMappings,
  providerSettingsSummary,
  readMapSettings,
  readWeatherOn,
  recordPasswordReset,
  saveMapSettings,
  saveProviderSettings,
  saveSavedMapping,
  saveWeatherOn,
  unenrolledUserId,
  updateMember,
} from "../data";
import { errorBody, jsonBody, notFound } from "../http";

/** How long an invitation link lasts. */
export const INVITATION_DAYS = 7;

const RANK: Record<MemberRole, number> = { owner: 3, admin: 2, member: 1 };

/**
 * Whether one role may act on another, or give it. The owner manages admins
 * and members; an admin manages members only. Nobody manages themself or
 * someone of their own rank here, and nobody is made owner.
 */
function outranks(actor: MemberRole, other: MemberRole): boolean {
  return RANK[actor] > RANK[other];
}

const forbidden = (c: Context<AppEnv>) =>
  c.json(errorBody("forbidden", "Your role cannot do this to this member"), 403);

/** The admin scope for this request. `adminOnly` has already let only the owner and admins in. */
const admin = (c: Context<AppEnv>) => adminScope(c.env.database, c.get("actor"));

const notConfigured = (c: Context<AppEnv>) =>
  c.json(errorBody("auth_not_configured", "Sign-in is not set up"), 503);

/**
 * `/api/v1/admin`: members, invitations and reset links. The owner and
 * admins only. Managing the install gives no access to anyone's data: nothing
 * here reads a profile.
 */
export const adminRoutes = new Hono<AppEnv>()
  .use(adminOnly)
  .get("/members", async (c) => {
    const body: MembersResponse = { members: await listMembers(admin(c)) };
    return c.json(body);
  })
  .patch("/members/:id", jsonBody(UpdateMemberRequest), async (c) => {
    const actor = c.get("actor").member;
    const change = c.req.valid("json");
    const target = await getMember(admin(c), c.req.param("id"));
    if (target === null) return notFound(c);
    if (target.member.version !== change.version) {
      const body: MemberResponse = { member: target.member };
      return c.json({ ...errorBody("version_conflict", "This member was changed"), ...body }, 409);
    }
    if (
      !outranks(actor.role, target.member.role) ||
      (change.role !== undefined && !outranks(actor.role, change.role))
    ) {
      return forbidden(c);
    }

    const result = await updateMember(admin(c), target.member.id, change.version, {
      ...(change.role ? { role: change.role } : {}),
      ...(change.status ? { status: change.status } : {}),
    });
    if (result === null) return notFound(c);
    if ("stale" in result) {
      const body: MemberResponse = { member: result.stale };
      return c.json({ ...errorBody("version_conflict", "This member was changed"), ...body }, 409);
    }

    // A disabled member's sessions end now. They are refused on every request
    // anyway; this also stops them using the sign-in library's own routes.
    if (result.updated.status === "disabled" && target.authUserId !== null) {
      const library = authFor(c);
      if (library !== null) {
        const context = await library.auth.$context;
        await context.internalAdapter.deleteUserSessions(target.authUserId);
      }
    }
    const body: MemberResponse = { member: result.updated };
    return c.json(body);
  })
  .post("/members/:id/reset-link", async (c) => {
    const actor = c.get("actor").member;
    const target = await getMember(admin(c), c.req.param("id"));
    if (target === null) return notFound(c);
    if (!outranks(actor.role, target.member.role)) return forbidden(c);
    const authUserId = target.authUserId;
    if (authUserId === null) {
      return c.json(errorBody("no_sign_in", "This member has no password to reset"), 409);
    }

    let token: string | null = null;
    const library = authFor(c, {
      onResetToken: (userId, made) => {
        if (userId === authUserId) token = made;
      },
    });
    if (library === null) return notConfigured(c);
    // Recorded first, so no link exists that its member is not shown (T0.13).
    // A read-only credential is refused here, before any link is made.
    await recordPasswordReset(admin(c), target.member.id);
    await library.auth.api.requestPasswordReset({ body: { email: target.member.email } });
    if (token === null) throw new Error("The sign-in library made no reset token");

    const body: ResetLinkResponse = {
      link: `${library.settings.origin}/reset-password#${token}`,
      expiresAt: new Date(Date.now() + RESET_LINK_SECONDS * 1000).toISOString(),
    };
    return c.json(body, 201);
  })
  // The food providers' settings (after T1.9): the USDA key, sealed with
  // AUTH_SECRET and never sent back, and the contact Open Food Facts asks for.
  .get("/providers", async (c) => {
    const secret = readAuthSettings(c.env)?.secret;
    if (!secret) return c.json(errorBody("auth_not_configured", "Sign-in is not set up"), 503);
    const body: ProviderSettingsResponse = await providerSettingsSummary(admin(c), secret);
    return c.json(body);
  })
  .put("/providers", jsonBody(PutProviderSettingsRequest), async (c) => {
    const secret = readAuthSettings(c.env)?.secret;
    if (!secret) return c.json(errorBody("auth_not_configured", "Sign-in is not set up"), 503);
    await saveProviderSettings(admin(c), secret, c.req.valid("json"));
    const body: ProviderSettingsResponse = await providerSettingsSummary(admin(c), secret);
    return c.json(body);
  })
  // The map under a track (T3.24, feature spec §66.2): "Show the map on
  // activities" and the credit line. The file itself is read at /profiles/:id/map/file.
  .get("/map", async (c) => {
    const body: MapSettingsResponse = await readMapSettings(admin(c));
    return c.json(body);
  })
  .put("/map", jsonBody(PutMapSettingsRequest), async (c) => {
    await saveMapSettings(admin(c), c.req.valid("json"));
    const body: MapSettingsResponse = await readMapSettings(admin(c));
    return c.json(body);
  })
  // Weather (T3.27, feature spec §75.2): "Show weather on activities", off unless turned on.
  .get("/weather", async (c) => {
    const body: WeatherSettingsResponse = { on: await readWeatherOn(admin(c)) };
    return c.json(body);
  })
  .put("/weather", jsonBody(PutWeatherSettingsRequest), async (c) => {
    await saveWeatherOn(admin(c), c.req.valid("json").on);
    const body: WeatherSettingsResponse = { on: await readWeatherOn(admin(c)) };
    return c.json(body);
  })
  .get("/invitations", async (c) => {
    const body: InvitationsResponse = {
      invitations: await listOpenInvitations(admin(c)),
    };
    return c.json(body);
  })
  .post("/invitations", jsonBody(CreateInvitationRequest), async (c) => {
    const actor = c.get("actor").member;
    const request = c.req.valid("json");
    if (!outranks(actor.role, request.role)) return forbidden(c);
    const library = authFor(c);
    if (library === null) return notConfigured(c);

    // Someone who signed up with this address and was never let in would
    // otherwise stop the invitee signing up. That sign-in can do nothing, so
    // it is removed.
    const unenrolled = await unenrolledUserId(admin(c), request.email);
    if (unenrolled !== null) {
      const context = await library.auth.$context;
      await context.internalAdapter.deleteUser(unenrolled);
    }

    const token = await invitationToken(library.settings.secret, request);
    const result = await createInvitation(admin(c), {
      id: request.id,
      email: request.email,
      role: request.role,
      invitedByMemberId: actor.id,
      tokenHash: await tokenHash(token),
      expiresAt: new Date(Date.now() + INVITATION_DAYS * 86_400_000).toISOString(),
    });
    if ("refused" in result) {
      return result.refused === "id_taken"
        ? c.json(errorBody("id_taken", "That ID is already in use"), 409)
        : c.json(errorBody("already_a_member", "Someone with this address is a member"), 409);
    }
    const body: CreateInvitationResponse = {
      invitation: result.invitation,
      link: `${library.settings.origin}/invitation#${token}`,
    };
    return c.json(body, 201);
  })
  .delete("/invitations/:id", async (c) => {
    await deleteOpenInvitation(admin(c), c.req.param("id"));
    return c.body(null, 204);
  })
  // Saved import mappings (T2.14, feature spec §31.3): the install's, made
  // by the owner or an admin for any member to use. Header pairs and
  // answers only; the schema has no room for a value from a file.
  .get("/import-mappings", async (c) => {
    const body: SavedMappingsResponse = { mappings: await listSavedMappings(admin(c)) };
    return c.json(body);
  })
  .put("/import-mappings/:id", jsonBody(SavedMapping), async (c) => {
    const mapping = c.req.valid("json");
    if (mapping.id !== c.req.param("id")) {
      return c.json(errorBody("id_mismatch", "The ID in the path and the body differ"), 400);
    }
    if (!(await saveSavedMapping(admin(c), mapping))) {
      return c.json(errorBody("too_many", "The install keeps no more saved mappings"), 409);
    }
    return c.json({ mapping });
  })
  .patch("/import-mappings/:id", jsonBody(RenameSavedMappingRequest), async (c) => {
    const scope = admin(c);
    const found = (await listSavedMappings(scope)).find((m) => m.id === c.req.param("id"));
    if (!found) return notFound(c);
    const mapping = { ...found, name: c.req.valid("json").name };
    await saveSavedMapping(scope, mapping);
    return c.json({ mapping });
  })
  .delete("/import-mappings/:id", async (c) => {
    await deleteSavedMapping(admin(c), c.req.param("id"));
    return c.body(null, 204);
  });
