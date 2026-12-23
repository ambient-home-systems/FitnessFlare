import { strings } from "../../strings";
import { Card } from "../../ui/Card";
import { Notice } from "../../ui/Notice";
import { Switch } from "../../ui/Switch";

const w = strings.weather;

/**
 * Weather under More (feature spec §75.2), for the owner and admins: one
 * switch for the install, and under it exactly what turning it on does and
 * what the service is told. Off until turned on: with it off nothing is
 * shown and nothing is asked of anyone. Each member can still leave it off
 * for themselves in Training settings.
 */
export function WeatherSettingsScreen({
  on,
  status,
  offline,
  onChange,
}: {
  on: boolean;
  status: "ready" | "saving" | "saved" | "failed";
  offline: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <>
      {status === "failed" ? <Notice problem>{w.failed}</Notice> : null}
      <Card>
        <Switch
          label={w.installSwitch}
          checked={on}
          disabled={offline || status === "saving"}
          onChange={onChange}
          hint={status === "saving" ? w.saving : status === "saved" ? w.saved : undefined}
        />
        {on ? null : <p className="mt-2 text-subhead text-ink-secondary">{w.installOff}</p>}
      </Card>
      <Card>
        <p className="text-body">{w.installWhat}</p>
        <p className="mt-2 text-body">{w.forecastWhat}</p>
        <p className="mt-2 text-subhead text-ink-secondary">{w.eachMember}</p>
        <p className="mt-3 text-footnote text-ink-secondary">{w.credit}</p>
      </Card>
      {offline ? <p className="px-1 text-footnote text-ink-secondary">{w.offline}</p> : null}
    </>
  );
}
