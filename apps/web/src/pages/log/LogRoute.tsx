import { useSearch } from "@tanstack/react-router";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { Card } from "../../ui/Card";
import { AddFoodPage } from "./AddFoodPage";

// The routes' components: Add food reads `?date=` and `?meal=`, already checked by the route.

export function LogRoute() {
  const { date, meal } = useSearch({ from: "/log" });
  return <AddFoodPage date={date} meal={meal} />;
}

/** Add food's Scan until scanning is built (T1.17): what comes next, and the way back. */
export function ScanRoute() {
  return (
    <SignedInFrame
      place="log"
      title={strings.log.scan.title}
      back={{ label: strings.log.scan.back, target: { to: "/log" } }}
    >
      {() => (
        <Card>
          <p className="text-subhead text-ink-secondary">{strings.shell.upcoming.scan}</p>
        </Card>
      )}
    </SignedInFrame>
  );
}
