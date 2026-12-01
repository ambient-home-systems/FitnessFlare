/**
 * The words of the household screens (T0.16): the members, the invitations
 * waiting, inviting someone, and one member's sign-in: a reset link, their
 * role, turning their sign-in off. For the owner and admins only.
 */

import type { GrantableRole, MemberRole } from "@fitnessflare/schema";

export const householdStrings = {
  title: "Household",
  /** The row under More that leads here. */
  moreRow: "Members and invitations",
  intro:
    "Who can sign in to FitnessFlare. Running the household manages sign-ins only: it shows nobody's diary or health data.",
  invite: "Invite someone",
  membersTitle: "Members",
  invitationsTitle: "Invitations waiting",
  noInvitations: "No invitation is waiting.",
  you: "You",
  turnedOff: "Sign-in turned off",
  roles: { owner: "Owner", admin: "Admin", member: "Member" } satisfies Record<MemberRole, string>,
  /** A member's row: their role, and whether their sign-in is off. Read by a screen reader as one line. */
  memberLabel: (name: string, role: string) => `${name}, ${role}`,
  worksUntil: (day: string) => `Works until ${day}`,
  expired: (day: string) => `Expired ${day}`,
  withdraw: "Withdraw",
  withdrawFor: (email: string) => `Withdraw the invitation for ${email}`,
  withdrawBusy: "Withdrawing…",
  problems: {
    loadFailed: "The household could not be loaded. Check the connection and try again.",
    withdrawFailed: "The invitation could not be withdrawn. Try again in a few minutes.",
    offline: "You are offline. What is shown is what this phone saved, and nothing can be changed.",
  },
} as const;

export const inviteStrings = {
  title: "Invite someone",
  intro:
    "FitnessFlare makes a link for one email address. Send it to them however you like: it works once, for 7 days.",
  email: "Their email",
  role: "What they can do",
  roleHints: {
    member: "Keeps their own diary. This is what most people need.",
    admin: "Also invites people and makes reset links for members. Still sees only their own data.",
  } satisfies Record<GrantableRole, string>,
  /** Shown to an admin, who can invite members only. */
  memberOnly: "They join as a member. Only the owner can invite an admin.",
  create: "Make invitation link",
  createBusy: "Making the link…",
  made: {
    title: "Invitation ready",
    body: (email: string, day: string) =>
      `Send this link to ${email}. It works once, until ${day}. Anyone with the link can use it, so send it only to them.`,
    linkLabel: "Invitation link",
    another: "Invite someone else",
    done: "Done",
  },
  problems: {
    emailInvalid: "Enter an email address, such as jordan@example.com.",
    alreadyMember: "Someone with this address is already a member.",
    failed: "The invitation could not be made. Try again in a few minutes.",
    offline: "You are offline. Making an invitation needs a connection.",
  },
} as const;

export const memberStrings = {
  role: "Role",
  email: "Email",
  joined: (day: string) => `Joined ${day}`,
  signInTitle: "Signing in",
  resetLink: "Make a reset link",
  resetLinkBusy: "Making the link…",
  resetHint: "For a forgotten password. Making a link does not change anything until it is used.",
  reset: {
    title: "Reset link ready",
    body: (name: string, day: string) =>
      `Send this link to ${name}. It sets a new password once, until ${day}, and signs them out everywhere else. Anyone with the link can use it, so send it only to them.`,
    linkLabel: "Reset link",
  },
  makeAdmin: "Make an admin",
  makeMember: "Make a member",
  roleBusy: "Changing…",
  turnOff: "Turn off sign-in",
  turnOffBusy: "Turning off…",
  turnOn: "Turn sign-in back on",
  turnOnBusy: "Turning on…",
  confirmOff: {
    title: (name: string) => `Turn off ${name}'s sign-in?`,
    body: "They are signed out on every device and cannot sign in until it is turned back on. Their data stays as it is.",
    confirm: "Turn off",
    cancel: "Cancel",
  },
  off: (name: string) => `${name}'s sign-in is turned off. Their data stays as it is.`,
  /** Why a member's row has no actions for the person looking. */
  cannotManage: {
    self: "This is you. Your own sign-in is under Passkeys and Authenticator app in More.",
    owner: "Nobody can change the owner's sign-in from here.",
    peer: "Only the owner can change an admin's sign-in.",
  },
  problems: {
    conflict:
      "Someone else changed this member a moment ago. This is how it stands now: try again.",
    noPassword: "This member has no password, so there is nothing to reset.",
    failed: "That did not work. Try again in a few minutes.",
    offline: "You are offline. Changing a member needs a connection.",
    notFound: "This member is not in the household any more.",
  },
} as const;

export const shareStrings = {
  share: "Share link",
  copy: "Copy link",
} as const;
