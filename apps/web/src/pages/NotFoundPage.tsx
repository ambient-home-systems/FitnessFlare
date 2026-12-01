import { PlainFrame } from "../shell/PlainFrame";
import { strings } from "../strings";
import { AppLink } from "../ui/AppLink";
import { Card } from "../ui/Card";

/** An address the app does not know. */
export function NotFoundPage() {
  return (
    <PlainFrame title={strings.app.notFound.title}>
      <Card>
        <p className="text-body">{strings.app.notFound.body}</p>
        <AppLink
          link={{ to: "/today" }}
          className="mt-3 inline-flex min-h-touch items-center font-semibold"
        >
          {strings.app.notFound.home}
        </AppLink>
      </Card>
    </PlainFrame>
  );
}
