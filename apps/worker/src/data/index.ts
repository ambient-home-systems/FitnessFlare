// What the rest of the Worker may import from data/. Nothing outside data/
// imports from data/core/ directly: the lint rule, the types and
// `pnpm check:data` all refuse it (implementation plan §4.6).
//
// Repositories and `openProfile()` are added here by T0.8. Every repository
// function takes a scope.
//
// `authAdapter` and the members functions reach system tables. Only src/auth/
// and the admin routes may import them; a lint rule refuses `authAdapter`
// anywhere else. T0.8 puts the members functions behind `systemScope()` and
// `adminScope()`.

export { authAdapter } from "./core/auth-adapter";
export { type AppBindings, appBindings } from "./core/bindings";
export type { Database } from "./core/database";
export {
  createInvitation,
  deleteOpenInvitation,
  getMember,
  isEmptyInstall,
  listMembers,
  listOpenInvitations,
  type MemberChanges,
  memberForSignIn,
  memberStatusForUser,
  type NewInvitation,
  openInvitationByTokenHash,
  type SignInIdentity,
  signInFactors,
  unenrolledUserId,
  updateMember,
} from "./core/members";
