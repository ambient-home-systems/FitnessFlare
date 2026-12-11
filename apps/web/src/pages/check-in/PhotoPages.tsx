import {
  LIMITS,
  type LocalDate,
  type MeResponse,
  newId,
  type ProgressPhoto,
} from "@fitnessflare/schema";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { deletePhoto, photoSrc, sendPhoto, usePhotos } from "../../api/checkIn";
import { ApiError } from "../../api/client";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import type { Target } from "../../ui/AppLink";
import { useRefresh } from "../foods/shared";
import { dayLinks } from "./DaySheets";
import { toPhoto } from "./fromServer";
import {
  AllPhotosScreen,
  CompareScreen,
  DayPhotosScreen,
  type PhotoDay,
  PhotoSheet,
} from "./PhotoScreens";
import { type Photo, type PhotoPlace, POSES, type Pose } from "./types";

/*
 * Progress photos on the member's own data (feature spec §28; T2.19): a
 * day's three poses, all photos and comparing. A photo is never kept on the
 * phone: its list's key is not in the saved query cache, the service worker
 * keeps no API answer, and with no connection every screen here draws
 * "Photos need a connection." in place of a picture, even when a list
 * fetched earlier is still in memory.
 */

const t = strings.checkIn.photos;
const TODAY_BACK = { label: strings.checkIn.history.back, target: { to: "/today" } as Target };

function useGo() {
  const navigate = useNavigate();
  return (target: Target) => void navigate({ to: target.to, search: target.search ?? {} } as never);
}

/** The member's photos, read only with a connection. */
function usePhotoList(profileId: string, online: boolean) {
  const photos = usePhotos(profileId, online);
  const list = photos.data?.photos;
  return { photos, list };
}

/** A photo as the screens draw it, at the size its place needs. */
function drawn(profileId: string, photo: ProgressPhoto, size: "thumb" | "display"): Photo {
  return toPhoto(photo, photoSrc(profileId, photo, size));
}

/** A send under way or failed, held by the page until the list shows the photo. */
type Pending =
  | { state: "sending"; percent: number; abort: AbortController }
  | { state: "failed"; why: "send" | "type" | "size"; retry?: () => void };

function DayContent({ me, date }: { me: MeResponse; date: LocalDate }) {
  const profileId = me.member.id;
  const online = useOnline();
  const refresh = useRefresh(profileId);
  const { photos, list } = usePhotoList(profileId, online);
  const [pending, setPending] = useState<Partial<Record<Pose, Pending>>>({});
  const [opened, setOpened] = useState<Pose | null>(null);
  const [asking, setAsking] = useState<"replace" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  /** The IDs of each pose's send, kept until it is placed, so Try again makes one photo. */
  const ids = useRef(new Map<Pose, { assetId: string; photoId: string }>());

  const ofDay = (list ?? []).filter((photo) => photo.localDate === date);
  const shownOf = (pose: Pose) => ofDay.find((photo) => photo.pose === pose);
  const setOne = (pose: Pose, next: Pending | null) =>
    setPending((now) => {
      const copy = { ...now };
      if (next) copy[pose] = next;
      else delete copy[pose];
      return copy;
    });

  const send = (pose: Pose, file: File, replaces?: string) => {
    if (file.size > LIMITS.photoBytes) {
      setOne(pose, { state: "failed", why: "size" });
      return;
    }
    let made = ids.current.get(pose);
    if (!made) {
      made = { assetId: newId(), photoId: newId() };
      ids.current.set(pose, made);
    }
    const abort = new AbortController();
    setOne(pose, { state: "sending", percent: 0, abort });
    void sendPhoto(profileId, {
      ...made,
      file,
      date,
      pose,
      replaces,
      signal: abort.signal,
      onProgress: (share) =>
        setOne(pose, { state: "sending", percent: Math.round(share * 100), abort }),
    })
      .then(async () => {
        ids.current.delete(pose);
        await refresh();
        setOne(pose, null);
      })
      .catch((error: unknown) => {
        if (abort.signal.aborted) {
          setOne(pose, null);
          return;
        }
        if (error instanceof ApiError && error.status === 415) {
          ids.current.delete(pose);
          setOne(pose, { state: "failed", why: "type" });
        } else if (error instanceof ApiError && (error.status === 413 || error.status === 422)) {
          ids.current.delete(pose);
          setOne(pose, { state: "failed", why: error.status === 413 ? "size" : "send" });
        } else {
          setOne(pose, { state: "failed", why: "send", retry: () => send(pose, file, replaces) });
        }
      });
  };

  const places = Object.fromEntries(
    POSES.map((pose): [Pose, PhotoPlace] => {
      const waiting = pending[pose];
      if (waiting?.state === "sending")
        return [pose, { state: "sending", percent: waiting.percent }];
      if (waiting?.state === "failed") return [pose, { state: "failed", why: waiting.why }];
      const photo = shownOf(pose);
      return [
        pose,
        photo ? { state: "shown", photo: drawn(profileId, photo, "thumb") } : { state: "empty" },
      ];
    }),
  ) as Record<Pose, PhotoPlace>;

  const openPhoto = opened ? shownOf(opened) : undefined;
  if (online && !list && photos.isError) {
    return (
      <AllPhotosScreen
        days="failed"
        offline={false}
        links={{ compare: dayLinks.compare }}
        onOpenDay={() => {}}
        onRetry={() => void photos.refetch()}
      />
    );
  }
  if (online && !list) {
    return (
      <AllPhotosScreen
        days="loading"
        offline={false}
        links={{ compare: dayLinks.compare }}
        onOpenDay={() => {}}
        onRetry={() => {}}
      />
    );
  }

  return (
    <>
      <DayPhotosScreen
        date={date}
        places={places}
        offline={!online}
        links={{ all: dayLinks.allPhotos, compare: dayLinks.compare }}
        onChoose={(pose, file) => send(pose, file)}
        onOpen={(pose) => {
          setAsking(null);
          setProblem(false);
          setOpened(pose);
        }}
        onCancel={(pose) => {
          const waiting = pending[pose];
          if (waiting?.state === "sending") waiting.abort.abort();
        }}
        onRetry={(pose) => {
          const waiting = pending[pose];
          if (waiting?.state === "failed" && waiting.retry) waiting.retry();
          else setOne(pose, null);
        }}
      />
      {openPhoto && online ? (
        <PhotoSheet
          photo={drawn(profileId, openPhoto, "display")}
          asking={asking}
          busy={busy}
          onAsk={setAsking}
          onReplace={(file) => {
            const pose = openPhoto.pose;
            setOpened(null);
            ids.current.delete(pose);
            send(pose, file, openPhoto.id);
          }}
          onDelete={() => {
            setBusy(true);
            setProblem(false);
            void deletePhoto(profileId, openPhoto.id)
              .catch(() => setProblem(true))
              .then(() => setOpened(null))
              .finally(() => {
                setBusy(false);
                void refresh();
              });
          }}
          onClose={() => setOpened(null)}
        />
      ) : null}
      {problem ? (
        <p role="alert" className="px-1 text-footnote text-danger">
          {strings.checkIn.sheet.failed}
        </p>
      ) : null}
    </>
  );
}

/** Photos for a day, opened from Today's row (§28). */
export function DayPhotosPage({ date }: { date: LocalDate }) {
  return (
    <SignedInFrame place="today" title={t.title} back={TODAY_BACK}>
      {(me) => <DayContent key={`${me.member.id}-${date}`} me={me} date={date} />}
    </SignedInFrame>
  );
}

/** The days that have photos, the newest first, each in pose order. */
export function photoDays(profileId: string, list: ProgressPhoto[]): PhotoDay[] {
  const days = new Map<LocalDate, Photo[]>();
  for (const photo of list) {
    const day = days.get(photo.localDate) ?? [];
    day.push(drawn(profileId, photo, "thumb"));
    days.set(photo.localDate, day);
  }
  return [...days.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, photos]) => ({ date, photos }));
}

function AllContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const go = useGo();
  const { photos, list } = usePhotoList(profileId, online);
  return (
    <AllPhotosScreen
      days={list ? photoDays(profileId, list) : photos.isError ? "failed" : "loading"}
      offline={!online}
      links={{ compare: dayLinks.compare }}
      onOpenDay={(date) => go(dayLinks.photos(date))}
      onRetry={() => void photos.refetch()}
    />
  );
}

/** Every day with photos (§28), at `/check-in/photos`, or one day's at `?day=`. */
export function PhotosPage({ day }: { day?: LocalDate }) {
  if (day) return <DayPhotosPage date={day} />;
  return (
    <SignedInFrame place="today" title={t.all} back={TODAY_BACK}>
      {(me) => <AllContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}

function CompareContent({ me }: { me: MeResponse }) {
  const profileId = me.member.id;
  const online = useOnline();
  const { photos, list } = usePhotoList(profileId, online);
  const [pose, setPose] = useState<Pose>("front");
  const [chosen, setChosen] = useState<{ left: LocalDate | null; right: LocalDate | null } | null>(
    null,
  );
  if (online && !list) {
    return (
      <AllPhotosScreen
        days={photos.isError ? "failed" : "loading"}
        offline={false}
        links={{ compare: dayLinks.compare }}
        onOpenDay={() => {}}
        onRetry={() => void photos.refetch()}
      />
    );
  }
  const posed = (list ?? [])
    .filter((photo) => photo.pose === pose)
    .map((photo) => drawn(profileId, photo, "display"));
  // The days begin as the first and the latest (§28).
  const days = posed.map((photo) => photo.date).sort();
  const left = chosen?.left ?? days[0] ?? null;
  const right = chosen?.right ?? days.at(-1) ?? null;
  return (
    <CompareScreen
      pose={pose}
      photos={posed}
      left={left}
      right={right}
      offline={!online}
      onPose={(next) => {
        setPose(next);
        setChosen(null);
      }}
      onLeft={(date) => setChosen({ left: date, right })}
      onRight={(date) => setChosen({ left, right: date })}
    />
  );
}

/** Comparing two days of a pose (§28). */
export function ComparePage() {
  return (
    <SignedInFrame
      place="today"
      title={t.compare}
      back={{ label: t.all, target: dayLinks.allPhotos }}
    >
      {(me) => <CompareContent key={me.member.id} me={me} />}
    </SignedInFrame>
  );
}
