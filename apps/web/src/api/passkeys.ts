import { useQuery } from "@tanstack/react-query";
import { listPasskeys, type PasskeyRecord } from "./auth";
import { SignedOutError } from "./client";
import { keys } from "./queries";

/**
 * The signed-in member's passkeys, from the sign-in library. Kept apart from
 * `queries.ts` so the library's client loads only with the pages that use it.
 */
/** The signed-in member's passkeys, from the sign-in library. */
export function usePasskeys(profileId: string | undefined) {
  return useQuery({
    queryKey: keys.passkeys(profileId ?? ""),
    enabled: profileId !== undefined,
    queryFn: async (): Promise<PasskeyRecord[]> => {
      const result = await listPasskeys();
      if (result.ok) return result.value;
      if (result.failure === "signedOut") throw new SignedOutError();
      throw new Error(`Passkeys could not be listed: ${result.failure}`);
    },
  });
}
