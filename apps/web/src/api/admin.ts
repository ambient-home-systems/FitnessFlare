import {
  type CreateInvitationRequest,
  CreateInvitationResponse,
  InvitationsResponse,
  type Member,
  MemberResponse,
  MembersResponse,
  newId,
  ProviderSettingsResponse,
  type PutProviderSettingsRequest,
  ResetLinkResponse,
  type UpdateMemberRequest,
} from "@fitnessflare/schema";
import { useQuery } from "@tanstack/react-query";
import { ApiError, api } from "./client";

/**
 * The household, for the owner and admins (T0.17): `/api/v1/admin`. Nothing
 * here reads anyone's data, only who can sign in. The keys begin with the
 * viewer's own ID, so one person's view of the household is never shown to
 * the next person on the phone.
 */
export const adminKeys = {
  members: (viewerId: string) => [viewerId, "admin", "members"] as const,
  invitations: (viewerId: string) => [viewerId, "admin", "invitations"] as const,
  providers: (viewerId: string) => [viewerId, "admin", "providers"] as const,
};

/** The members, once the viewer is known (an empty ID waits). */
export function useMembers(viewerId: string) {
  return useQuery({
    queryKey: adminKeys.members(viewerId),
    enabled: viewerId !== "",
    // Who has joined changes while the owner waits: asked again each time a page opens.
    staleTime: 0,
    queryFn: async () => (await api("/admin/members", { schema: MembersResponse })).members,
  });
}

export function useInvitations(viewerId: string) {
  return useQuery({
    queryKey: adminKeys.invitations(viewerId),
    staleTime: 0,
    queryFn: async () =>
      (await api("/admin/invitations", { schema: InvitationsResponse })).invitations,
  });
}

/**
 * Makes an invitation. The ID is made here, once per press, so a request sent
 * twice makes one invitation and the same link. `alreadyMember` when the
 * address belongs to a member.
 */
export async function createInvitation(
  invitation: Omit<CreateInvitationRequest, "id">,
  id: string = newId(),
): Promise<CreateInvitationResponse | "alreadyMember"> {
  try {
    return await api("/admin/invitations", {
      method: "POST",
      body: { id, ...invitation },
      schema: CreateInvitationResponse,
    });
  } catch (error) {
    if (error instanceof ApiError && error.code === "already_a_member") return "alreadyMember";
    throw error;
  }
}

/** Withdraws an invitation. Withdrawing one already gone is not a failure. */
export async function withdrawInvitation(id: string): Promise<void> {
  await api(`/admin/invitations/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** A one-time link that sets a new password. `noPassword` for a member with no password to reset. */
export async function makeResetLink(memberId: string): Promise<ResetLinkResponse | "noPassword"> {
  try {
    return await api(`/admin/members/${encodeURIComponent(memberId)}/reset-link`, {
      method: "POST",
      schema: ResetLinkResponse,
    });
  } catch (error) {
    if (error instanceof ApiError && error.code === "no_sign_in") return "noPassword";
    throw error;
  }
}

/**
 * Changes a member's role or turns their sign-in off or on, naming the
 * version the screen showed. On a stale version the answer is the member as
 * they now stand, marked `conflict`, and nothing is changed.
 */
export async function updateMember(
  memberId: string,
  change: UpdateMemberRequest,
): Promise<{ member: Member; conflict: boolean }> {
  try {
    const { member } = await api(`/admin/members/${encodeURIComponent(memberId)}`, {
      method: "PATCH",
      body: change,
      schema: MemberResponse,
    });
    return { member, conflict: false };
  } catch (error) {
    if (error instanceof ApiError && error.code === "version_conflict") {
      const current = MemberResponse.safeParse(error.body);
      if (current.success) return { member: current.data.member, conflict: true };
    }
    throw error;
  }
}

/**
 * The food providers' settings (after T1.9): where the USDA key comes from and
 * its last four characters, never the key; and Open Food Facts' contact.
 */
export function useProviderSettings(viewerId: string) {
  return useQuery({
    queryKey: adminKeys.providers(viewerId),
    queryFn: () => api("/admin/providers", { schema: ProviderSettingsResponse }),
  });
}

/** Saves them: a field left out is unchanged, null removes it. Answers the settings as saved. */
export async function saveProviderSettings(
  change: PutProviderSettingsRequest,
): Promise<ProviderSettingsResponse> {
  return api("/admin/providers", { method: "PUT", body: change, schema: ProviderSettingsResponse });
}
