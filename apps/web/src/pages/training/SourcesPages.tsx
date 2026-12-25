import { EXERCISE_SOURCES, type MeResponse, newId } from "@fitnessflare/schema";
import { Navigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMap } from "../../api/activities";
import { ApiError } from "../../api/client";
import {
  retryCatalogImport,
  startCatalogImport,
  useCatalogImports,
  useCatalogSources,
} from "../../api/training";
import { useOnline } from "../../api/useOnline";
import { useWeatherOn } from "../../api/weather";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { Notice } from "../../ui/Notice";
import { ScreenProblem } from "../../ui/ScreenProblem";
import { catalogImportOf, sourceOf } from "./fromServer";
import { ListLoading } from "./library/LibraryScreen";
import { CreditsScreen, SourcesScreen } from "./more/SourcesScreens";
import type { CatalogSource } from "./types";
import { useTrainingRefresh } from "./useTrainingData";

const t = strings.training;
const MORE_BACK = { label: strings.more.title, target: { to: "/more" } };

/** Each source, in order, as its card shows it, also before an import has read it. */
function sourcesOf(
  list: {
    source: (typeof EXERCISE_SOURCES)[number];
    lastImportedAt: string | null;
    exercises: number;
    retired: number;
    pictures: number;
  }[],
  timeZone: string,
): CatalogSource[] {
  return EXERCISE_SOURCES.map((source) =>
    sourceOf(
      list.find((status) => status.source === source) ?? {
        source,
        exercises: 0,
        retired: 0,
        pictures: 0,
        lastImportedAt: null,
      },
      timeZone,
    ),
  );
}

// Exercise library, for the owner and admins (§55.1).

function SourcesContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const refresh = useTrainingRefresh(profileId);
  const answer = useCatalogImports(profileId);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState(false);
  const startId = useRef(newId());
  const view = answer.data?.import ?? null;
  const ended = view && view.status !== "working" ? `${view.id}:${view.status}` : null;
  // The catalog itself is asked for again when an import ends while the screen is open.
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (ended === null) return;
    if (seen.current !== null && seen.current !== ended) void refresh();
    seen.current = ended;
  }, [ended, refresh]);

  if (!answer.data) {
    return answer.isError ? (
      <ScreenProblem
        title={t.sources.loadFailed.title}
        body={t.sources.loadFailed.body}
        onRetry={() => void answer.refetch()}
      />
    ) : (
      <ListLoading />
    );
  }
  const job = confirming
    ? { state: "confirming" as const }
    : catalogImportOf(view, answer.data.sources);

  const run = (request: Promise<unknown>) => {
    setProblem(false);
    request
      .then(() => {
        startId.current = newId();
        void answer.refetch();
      })
      .catch((error: unknown) => {
        // Another import already working is not a failure: it is shown.
        if (!(error instanceof ApiError && error.status === 409)) setProblem(true);
        void answer.refetch();
      });
  };

  return (
    <>
      {problem ? <Notice problem>{t.sources.startFailed}</Notice> : null}
      <SourcesScreen
        sources={sourcesOf(answer.data.sources, me.member.timeZone)}
        job={job}
        offline={!online}
        onStart={() => setConfirming(true)}
        onConfirm={() => {
          setConfirming(false);
          run(startCatalogImport(profileId, startId.current));
        }}
        onCancel={() => setConfirming(false)}
        onRetry={() => {
          if (view) run(retryCatalogImport(profileId, view.id));
        }}
      />
    </>
  );
}

/** Exercise library under More (feature spec §55.1): the owner and admins bring the catalog in. */
export function ExerciseSourcesPage() {
  return (
    <SignedInFrame place="more" title={t.sources.title} back={MORE_BACK}>
      {(me) =>
        me.member.role === "member" ? (
          <Navigate to="/more" replace />
        ) : (
          <SourcesContent key={me.member.id} me={me} />
        )
      }
    </SignedInFrame>
  );
}

// Credits, for every member (§55.2).

function CreditsContent({ me }: { me: MeResponse }) {
  const answer = useCatalogSources(me.member.id);
  const map = useMap(me.member.id);
  const weather = useWeatherOn(me.member.id);
  if (!answer.data) {
    return answer.isError ? (
      <ScreenProblem
        title={t.sources.loadFailed.title}
        body={t.sources.loadFailed.body}
        onRetry={() => void answer.refetch()}
      />
    ) : (
      <ListLoading />
    );
  }
  return (
    <CreditsScreen
      sources={sourcesOf(answer.data.sources, me.member.timeZone)}
      mapCredit={map.data?.map?.credit ?? null}
      weather={weather.data?.on === true}
    />
  );
}

export function CreditsPage() {
  return (
    <SignedInFrame place="more" title={t.credits.title} back={MORE_BACK}>
      {(me) => <CreditsContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}
