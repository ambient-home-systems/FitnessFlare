import type { MeResponse } from "@fitnessflare/schema";
import { Navigate } from "@tanstack/react-router";
import type { ReactNode } from "react";

/**
 * The household's pages are for the owner and admins. Anyone else who opens
 * one is taken to More, where the way in is not shown to them. The server
 * refuses them anyway (403 from every admin route).
 */
export function AdminOnly({ me, children }: { me: MeResponse; children: ReactNode }) {
  if (me.member.role === "member") {
    return <Navigate to="/more" replace />;
  }
  return <>{children}</>;
}
