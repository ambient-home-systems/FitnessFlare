import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { FIRST_5K_DUE } from "../../../mock/programs";
import { strings } from "../../../strings";
import { ProgramScreen } from "./ProgramScreens";

const NOTHING = () => {};

function draw(enrolment: typeof FIRST_5K_DUE | null) {
  return (
    <ProgramScreen
      programKey="first_5k"
      enrolment={enrolment}
      other={null}
      today="2026-12-25"
      distanceUnit="mi"
      sheet={null}
      status="ready"
      offline={false}
      links={{
        session: () => ({ to: "/training/programs" }),
        program: () => ({ to: "/training/programs" }),
      }}
      onAskStart={NOTHING}
      onStart={NOTHING}
      onAskStop={NOTHING}
      onStop={NOTHING}
      onAskWeekdays={NOTHING}
      onSaveWeekdays={NOTHING}
      onRepeatWeek={NOTHING}
      onAskMove={NOTHING}
      onMove={NOTHING}
      onClose={NOTHING}
    />
  );
}

/** Lets the test bring the member's program in, as its answer arriving would. */
let arrive = NOTHING;

function Page() {
  const [enrolment, setEnrolment] = useState<typeof FIRST_5K_DUE | null>(null);
  arrive = () => setEnrolment(FIRST_5K_DUE);
  return draw(enrolment);
}

describe("ProgramScreen", () => {
  it("draws Stop as a button of its own when the member's program arrives, never Start changed into it", async () => {
    // One element changed from Start's colours to Stop's fades between them,
    // and a check of its contrast read it half way (CI, 25 Dec 2026).
    const router = createRouter({
      routeTree: createRootRoute({ component: Page }),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    await act(async () => {
      await router.load();
    });
    render(<RouterProvider router={router} />);
    await act(async () => {});
    const start = screen.getByRole("button", { name: strings.programs.start });
    act(() => arrive());
    const stop = screen.getByRole("button", { name: strings.programs.stop });
    expect(stop).not.toBe(start);
    expect(start.isConnected).toBe(false);
  });
});
