import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Something the member should know, in the notice colours (apps/web/DESIGN.md,
 * Notice). A standing condition, such as being offline, is a status and brings
 * its own icon. A problem, such as a sign-in that failed, is announced at once
 * and always carries the warning icon, so colour is never the only signal.
 *
 * A band runs edge to edge across the top of the page; an inline notice sits
 * in the column with the cards.
 */
export function Notice({
  children,
  icon,
  problem = false,
  band = false,
  action,
}: {
  children: ReactNode;
  icon?: ReactNode;
  problem?: boolean;
  band?: boolean;
  /** A button or link at the end, such as "Sign in again". */
  action?: ReactNode;
}) {
  const shown = icon ?? (problem ? <TriangleAlert aria-hidden="true" size={20} /> : null);
  return (
    <div
      role={problem ? "alert" : "status"}
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 bg-notice text-subhead font-semibold text-on-notice ${
        band ? "px-4 py-2" : "rounded-md px-4 py-3"
      }`}
    >
      <p className="flex min-w-0 flex-1 basis-56 items-start gap-2">
        {shown ? <span className="mt-px flex-none">{shown}</span> : null}
        <span>{children}</span>
      </p>
      {action}
    </div>
  );
}
