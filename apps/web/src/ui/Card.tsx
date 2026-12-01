import type { ReactNode } from "react";

/**
 * A grouped section: a white card on the grey ground (in dark, a grey card on
 * black), 14 px corners and the faint card shadow. Content sits 16 px in.
 */
export function Card({
  children,
  label,
  className = "",
  flush = false,
}: {
  children: ReactNode;
  /** Names the card for assistive technology when it has no heading of its own. */
  label?: string;
  className?: string;
  /** For a card of rows: the rows bring their own padding. */
  flush?: boolean;
}) {
  return (
    <section
      aria-label={label}
      className={`rounded-md bg-surface shadow-card ${flush ? "" : "p-4"} ${className}`}
    >
      {children}
    </section>
  );
}

/** A section title over a group of cards, in title 3. */
export function SectionTitle({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 id={id} className="px-1 pt-3 text-title3 font-bold">
      {children}
    </h2>
  );
}

/** The rows of a flush card, each below a hairline that starts 16 px in, as in iOS. */
export function Rows({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul
      aria-label={label}
      className="[&>li+li]:border-t [&>li+li]:border-rule [&>li]:ml-4 [&>li]:pr-4"
    >
      {children}
    </ul>
  );
}
