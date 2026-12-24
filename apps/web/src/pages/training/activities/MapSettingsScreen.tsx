import { MAP_CREDIT_LENGTH } from "@fitnessflare/schema";
import { Map as MapIcon } from "lucide-react";
import { useState } from "react";
import { strings } from "../../../strings";
import { Button } from "../../../ui/Button";
import { Card } from "../../../ui/Card";
import { TextField } from "../../../ui/Field";
import { Notice } from "../../../ui/Notice";
import { Switch } from "../../../ui/Switch";
import type { MapFile } from "./types";

const t = strings.activities.map;

/** The file's area as a small outline on a quiet ground, true to shape at its latitude. */
function Outline({ bounds, label }: { bounds: MapFile["bounds"]; label: string }) {
  const [west, south, east, north] = bounds;
  const mid = (((south + north) / 2) * Math.PI) / 180;
  const w = Math.max((east - west) * Math.cos(mid), 0.0001);
  const h = Math.max(north - south, 0.0001);
  const size = 120;
  const scale = (size - 16) / Math.max(w, h);
  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      className="flex-none rounded-sm bg-surface-sunk"
    >
      <rect
        x={(size - w * scale) / 2}
        y={(size - h * scale) / 2}
        width={w * scale}
        height={h * scale}
        className="fill-accent stroke-accent"
        fillOpacity={0.16}
        strokeWidth={2}
      />
    </svg>
  );
}

/**
 * Map, under More, for the owner and admins (feature spec §66.2): whether
 * the install has a tiles file; with one, its size, the area it covers in
 * words and as an outline, its credit line, and the switch; with none, what
 * such a file is and where its steps are. The app has no upload for it.
 */
export function MapSettingsScreen({
  file,
  on,
  status,
  offline,
  onSave,
}: {
  file: MapFile | null;
  on: boolean;
  status: "ready" | "saving" | "failed";
  offline: boolean;
  onSave: (change: { on: boolean; credit: string }) => void;
}) {
  const [credit, setCredit] = useState(file?.credit ?? "");
  const [shown, setShown] = useState(on);
  return (
    <div className="flex flex-col gap-3">
      <p className="px-1 text-subhead text-ink-secondary">{t.intro}</p>
      {offline ? <Notice>{t.needsConnection}</Notice> : null}
      {status === "failed" ? <Notice problem>{t.failed}</Notice> : null}
      {file === null ? (
        <Card>
          <MapIcon aria-hidden="true" size={28} className="text-ink-secondary" />
          <h2 className="mt-2 text-body font-bold">{t.noFile}</h2>
          <p className="mt-1 text-subhead text-ink-secondary">{t.noFileBody}</p>
        </Card>
      ) : (
        <>
          <Card>
            <h2 className="text-body font-bold">{t.file}</h2>
            <div className="mt-3 flex items-start gap-4">
              <Outline bounds={file.bounds} label={t.outline(file.area)} />
              <dl className="min-w-0 flex-1 text-subhead">
                <dt className="text-footnote text-ink-secondary">{t.size}</dt>
                <dd>{strings.fileSize(file.sizeBytes)}</dd>
                <dt className="mt-2 text-footnote text-ink-secondary">{t.area}</dt>
                <dd>{file.area}</dd>
              </dl>
            </div>
          </Card>
          <Card>
            <Switch
              label={t.show}
              checked={shown}
              disabled={offline}
              onChange={setShown}
              hint={shown ? t.showOn : t.showOff}
            />
            <TextField
              className="mt-3"
              label={t.credit}
              value={credit}
              onChange={setCredit}
              hint={t.creditHint}
              maxLength={MAP_CREDIT_LENGTH}
            />
          </Card>
          <Button
            full
            disabled={offline}
            busy={status === "saving" ? t.saving : false}
            onClick={() => onSave({ on: shown, credit })}
          >
            {t.save}
          </Button>
        </>
      )}
    </div>
  );
}
