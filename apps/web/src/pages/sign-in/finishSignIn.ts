import type { QueryClient } from "@tanstack/react-query";
import { signOut } from "../../api/auth";
import { ApiError } from "../../api/client";
import { fetchMe, keys } from "../../api/queries";
import { markSignedIn } from "../../api/session";

/**
 * What follows a sign-in or a sign-up the library accepted: forget anything
 * cached from before, then ask `/me`, whose first request makes the member
 * (implementation plan §5.2). A sign-in with no member behind it (`refused`)
 * is signed out again, so nobody is left holding a session that opens nothing.
 */
export async function finishSignIn(queryClient: QueryClient): Promise<"ok" | "refused" | "failed"> {
  queryClient.clear();
  markSignedIn();
  try {
    await queryClient.fetchQuery({ queryKey: keys.me, queryFn: fetchMe });
    return "ok";
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      await signOut();
      queryClient.clear();
      return "refused";
    }
    return "failed";
  }
}
