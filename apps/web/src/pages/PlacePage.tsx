import type { Place } from "../shell/nav";
import { SignedInFrame } from "../shell/SignedInFrame";
import { strings } from "../strings";
import { Card } from "../ui/Card";

/**
 * Today, Foods, Log and Goals until Phase 1 builds them (T0.12): the shell,
 * signed in, with a line saying what comes next. Nothing here reads health data.
 */
export function PlacePage({ place }: { place: Exclude<Place, "more"> }) {
  return (
    <SignedInFrame place={place} title={strings.shell.places[place]}>
      {() => (
        <Card>
          <p className="text-subhead text-ink-secondary">{strings.shell.upcoming[place]}</p>
        </Card>
      )}
    </SignedInFrame>
  );
}
