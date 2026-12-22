import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ALEX_PROFILE } from "../../mock/goals";
import { MOCK_DAYS, MOCK_TODAY } from "../../mock/today";
import { strings } from "../../strings";
import type { Profile } from "../goals/types";
import { ProfileSettingsScreen } from "./SettingsScreens";

afterEach(cleanup);

function profileScreen(profile: Profile) {
  return (
    <ProfileSettingsScreen
      profile={profile}
      units={MOCK_DAYS.midday.units}
      today={MOCK_TODAY}
      phoneZone={profile.timeZone}
      zones={[profile.timeZone]}
      status="ready"
      offline={false}
      onSave={() => {}}
    />
  );
}

const save = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: strings.settings.save }).disabled;

describe("profile", () => {
  it("a newer profile from the server fills untouched fields again, and is not a change", () => {
    // The saved copy is drawn first, then the server's answer arrives.
    const { rerender } = render(profileScreen({ ...ALEX_PROFILE, heightCm: null }));
    expect(save()).toBe(true);
    rerender(profileScreen(ALEX_PROFILE));
    expect(save()).toBe(true);
    expect(screen.queryByText(strings.settings.profile.changesTarget)).toBeNull();
  });

  it("a newer profile from the server keeps a change the member has typed", () => {
    const { rerender } = render(profileScreen({ ...ALEX_PROFILE, heightCm: null }));
    fireEvent.click(screen.getByRole("radio", { name: strings.settings.profile.sexes.female }));
    expect(save()).toBe(false);
    rerender(profileScreen(ALEX_PROFILE));
    expect(save()).toBe(false);
  });
});
