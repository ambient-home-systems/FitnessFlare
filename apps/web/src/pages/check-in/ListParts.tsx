import type { ReactNode } from "react";
import { Card } from "../../ui/Card";
import { Skeleton } from "../../ui/Skeleton";

/*
 * The parts Check-in's lists share (T2.10): a list loading, an empty list,
 * a row that opens something, and grouping by day.
 */

/** A list loading: grey bars, with the words for a screen reader. */
export function ListLoading({ words }: { words: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <p className="sr-only">{words}</p>
      <Card>
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="mt-4 h-4 w-1/2" />
        <Skeleton className="mt-4 h-4 w-2/3" />
      </Card>
    </div>
  );
}

/** A list's empty card: what it holds once something is logged. */
export function EmptyList({ title, hint }: { title: string; hint: string }) {
  return (
    <Card>
      <p className="text-body font-semibold">{title}</p>
      <p className="mt-1 text-subhead text-ink-secondary">{hint}</p>
    </Card>
  );
}

export const OPEN_ROW =
  "transition-ff flex min-h-touch w-full items-center gap-3 py-2 text-left hover:bg-surface-sunk disabled:cursor-not-allowed disabled:opacity-40";

/** Items grouped under a key, keeping their order. */
export function groupBy<T>(items: T[], key: (item: T) => string): [string, T[]][] {
  const groups: [string, T[]][] = [];
  for (const item of items) {
    const k = key(item);
    const last = groups.at(-1);
    if (last && last[0] === k) last[1].push(item);
    else groups.push([k, [item]]);
  }
  return groups;
}

/** A line under a row's main words, such as a note. */
export function RowNote({ children }: { children: ReactNode }) {
  return <span className="block text-footnote text-ink-secondary">{children}</span>;
}
