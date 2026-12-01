import { Link } from "@tanstack/react-router";
import type { AnchorHTMLAttributes, Ref } from "react";

/**
 * Where a link on a screen leads. A screen is handed its addresses by its page
 * or by the mock harness, which points them at mock screens, so a screen never
 * knows which of the two it is in.
 */
export type Target = { to: string; search?: Record<string, string> };

const EXACT = { exact: true, includeSearch: true } as const;

/** A link inside the app, to an address given as a `Target`. */
export function AppLink({
  link,
  ref,
  replace,
  ...rest
}: {
  link: Target;
  ref?: Ref<HTMLAnchorElement>;
  /** Replaces the current address instead of adding one to the history. */
  replace?: boolean;
} & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "target">) {
  // The router types each address against its route table; a Target is
  // checked where it is made instead, so it is passed through unchecked here.
  // The router marks a link to the address on screen with
  // aria-current="page". It is told to match the whole address, search
  // included, since by default "/" would match everywhere; a link that is
  // current for another reason (More, from a screen inside it) says so itself.
  return (
    <Link
      ref={ref}
      to={link.to as "/"}
      search={(link.search ?? {}) as never}
      replace={replace}
      activeOptions={EXACT}
      {...rest}
    />
  );
}
