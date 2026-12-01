import { PlainFrame } from "../shell/PlainFrame";
import { strings } from "../strings";
import { Card } from "../ui/Card";

/** What the app's address shows until T0.12 connects the signed-in screens. */
export function HoldingPage() {
  return (
    <PlainFrame title={strings.app.name}>
      <Card>
        <p className="text-body">{strings.app.holding}</p>
      </Card>
    </PlainFrame>
  );
}

/** An address the app does not know. */
export function NotFoundPage() {
  return (
    <PlainFrame title={strings.app.notFound.title}>
      <Card>
        <p className="text-body">{strings.app.notFound.body}</p>
      </Card>
    </PlainFrame>
  );
}
