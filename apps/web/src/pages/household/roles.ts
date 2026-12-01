import type { GrantableRole, MemberRole } from "@fitnessflare/schema";

const RANK: Record<MemberRole, number> = { owner: 3, admin: 2, member: 1 };

/**
 * Whether one role may manage another, as the admin routes decide it
 * (implementation plan §5.4): the owner manages admins and members, an admin
 * members only, and nobody manages themself. The screens use it to offer only
 * what the server would allow; the server still decides.
 */
export function mayManage(
  viewer: { id: string; role: MemberRole },
  member: { id: string; role: MemberRole },
): boolean {
  return viewer.id !== member.id && RANK[viewer.role] > RANK[member.role];
}

/** The roles a viewer may give, in an invitation or a change of role. */
export function grantableRoles(viewer: MemberRole): GrantableRole[] {
  return viewer === "owner" ? ["member", "admin"] : ["member"];
}

/** Why a member's page offers the viewer nothing, or null when it offers something. */
export function whyNot(
  viewer: { id: string; role: MemberRole },
  member: { id: string; role: MemberRole },
): "self" | "owner" | "peer" | null {
  if (viewer.id === member.id) return "self";
  if (member.role === "owner") return "owner";
  return mayManage(viewer, member) ? null : "peer";
}
