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
  resetHint:
    "For a forgotten password. Making a link changes nothing until it is used, and the member is shown that you made it.",
  reset: {
    title: "Reset link ready",
    body: (name: string, day: string) =>
      `Send this link to ${name}. It sets a new password once, until ${day}, signs them out everywhere else and removes their passkeys. Anyone with the link can use it, so send it only to them. ${name} is shown that you made it.`,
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

/** The food providers' settings, for the owner and admins under More (after T1.9). */
export const providerSettingsStrings = {
  title: "Food providers",
  moreRow: "Food providers",
  intro:
    "Searching online asks Open Food Facts and USDA FoodData Central. These settings are the household's, not one member's.",
  usda: {
    title: "USDA FoodData Central",
    states: {
      none: "No key yet. Searching online asks Open Food Facts only.",
      app: (last4: string) => `A key is saved, ending ${last4}.`,
      unreadable:
        "A key is saved, but it cannot be read since the install's sign-in secret changed. Enter it again.",
    },
    field: "New key",
    fieldHint:
      "A free key from FoodData Central's sign-up page. It is kept sealed and never shown again.",
    signUp: "Get a key",
    remove: "Remove the key",
    removing: "Removing…",
  },
  contact: {
    title: "Contact for Open Food Facts",
    field: "Email address",
    hint: "Open Food Facts asks apps to say who to write to about their traffic. Leave blank to send the app's name alone.",
  },
  save: "Save",
  saving: "Saving…",
  saved: "Saved",
  problems: {
    badKey: "That is not a FoodData Central key: letters and digits, 20 or more.",
    badEmail: "That is not an email address.",
    loadFailed: "The settings did not load. Check the connection and try again.",
    failed: "The settings could not be saved. What you typed is still here; try again.",
    offline: "You are offline. Changing these needs a connection.",
  },
} as const;
