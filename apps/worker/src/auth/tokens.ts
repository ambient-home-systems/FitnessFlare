/**
 * The token in an invitation link. It is worked out from the invitation (its
 * ID, address and role) and the sign-in secret, so asking for the same
 * invitation twice gives the same link, and a copy of the database alone
 * cannot make one. Only its hash is stored. The address and role are in it so
 * that an ID used again, after its invitation was withdrawn, for another
 * address or role, never gives the old link's holder a working token (the
 * T0.13 review, issue #25).
 */
export async function invitationToken(
  secret: string,
  invitation: { id: string; email: string; role: string },
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(
      `fitnessflare invitation ${invitation.id} ${invitation.email} ${invitation.role}`,
    ),
  );
  return base64url(new Uint8Array(mac));
}

/** SHA-256 of a token, in hex: what the invitations table keeps. */
export async function tokenHash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** A token as it may appear in a link: base64url, of a sensible length. */
export function isTokenShaped(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(value);
}
