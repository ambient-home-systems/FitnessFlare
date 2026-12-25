import { type MeResponse, newId } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ApiError } from "../../api/client";
import { deleteExport, exportFileHref, makeExport, useExport } from "../../api/exports";
import { keys } from "../../api/queries";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { useToday } from "../today/useToday";
import { ExportScreen } from "./ExportScreen";
import { toExportState } from "./exportFromServer";

/*
 * The export on the member's own data (the rest of T2.21, after T2.17's
 * job; feature spec §32). Making one starts a job the member can leave; the
 * screen asks about it again every two seconds while it is made. Nothing of
 * it is kept on the phone: the export needs a connection.
 */

const t = strings.exports;
const MORE_BACK = { label: strings.more.title, target: { to: "/more" } };

export function ExportPage() {
  return (
    <SignedInFrame place="more" title={t.title} back={MORE_BACK}>
      {(me) => <ExportContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}

function ExportContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const timeZone = me.member.timeZone;
  const online = useOnline();
  const today = useToday();
  const queryClient = useQueryClient();
  const current = useExport(profileId);
  const [asking, setAsking] = useState<"replace" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [pressFailed, setPressFailed] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  // One ID for each export the member asks for, kept until it is made, so a
  // press sent again after a dropped answer makes one export.
  const pendingId = useRef<string | null>(null);

  const press = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setPressFailed(false);
    try {
      await work();
      setAsking(null);
    } catch (error) {
      // A read-only sign-in is refused every write; the screen then says why.
      if (error instanceof ApiError && error.status === 403) setReadOnly(true);
      // One already being made, perhaps from another phone: show it.
      else if (!(error instanceof ApiError && error.code === "export_running"))
        setPressFailed(true);
    } finally {
      setBusy(false);
      void queryClient.invalidateQueries({ queryKey: keys.export(profileId) });
    }
  };

  const view = current.data?.export ?? null;
  return (
    <ExportScreen
      current={toExportState(view, timeZone)}
      photoCount={current.data?.photos ?? 0}
      trackCount={current.data?.tracks ?? 0}
      today={today}
      timeZone={timeZone}
      asking={asking}
      busy={busy}
      loading={current.data === undefined && !current.isError}
      loadFailed={current.isError && current.data === undefined}
      offline={!online}
      readOnly={readOnly}
      pressFailed={pressFailed}
      downloadHref={view === null ? "" : exportFileHref(profileId, view.id)}
      onAsk={(next) => {
        setPressFailed(false);
        setAsking(next);
      }}
      onMake={(photos, tracks) =>
        void press(async () => {
          pendingId.current ??= newId();
          const made = await makeExport(profileId, pendingId.current, photos, tracks);
          pendingId.current = null;
          queryClient.setQueryData(keys.export(profileId), {
            export: made,
            photos: current.data?.photos ?? 0,
            tracks: current.data?.tracks ?? 0,
          });
        })
      }
      onDelete={() => {
        if (view === null) return;
        void press(async () => {
          try {
            await deleteExport(profileId, view.id);
          } catch (error) {
            // Gone already: that is what was asked for.
            if (!(error instanceof ApiError && error.status === 404)) throw error;
          }
        });
      }}
      onRetry={() => void current.refetch()}
    />
  );
}
