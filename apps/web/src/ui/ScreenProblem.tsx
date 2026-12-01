import { TriangleAlert } from "lucide-react";
import { strings } from "../strings";
import { Button } from "./Button";
import { Card } from "./Card";

/**
 * What a page shows in place of its content when what it needs did not
 * arrive: what went wrong, plainly, and a way to try again.
 */
export function ScreenProblem({
  title,
  body,
  onRetry,
}: {
  title: string;
  body: string;
  onRetry?: () => void;
}) {
  return (
    <Card>
      <div role="alert" className="flex items-start gap-3">
        <TriangleAlert aria-hidden="true" size={24} className="mt-0.5 flex-none text-warn" />
        <div className="min-w-0">
          <h2 className="text-body font-bold">{title}</h2>
          <p className="mt-1 text-subhead text-ink-secondary">{body}</p>
        </div>
      </div>
      {onRetry ? (
        <Button variant="secondary" full className="mt-4" onClick={onRetry}>
          {strings.common.tryAgain}
        </Button>
      ) : null}
    </Card>
  );
}
