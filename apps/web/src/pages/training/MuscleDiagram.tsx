import type { Muscle } from "@fitnessflare/schema";
import { strings } from "../../strings";

const t = strings.training.exercise;

/** A shape of the drawing: an ellipse, a rounded box, or a path, in a 120 by 250 view. */
type Shape =
  | { e: [cx: number, cy: number, rx: number, ry: number] }
  | { r: [x: number, y: number, w: number, h: number, radius: number] }
  | { d: string };

/** The same shape on both sides of the body, mirrored about its middle (x = 60). */
const pair = (shape: Shape): Shape[] => {
  if ("e" in shape) {
    const [cx, cy, rx, ry] = shape.e;
    return [shape, { e: [120 - cx, cy, rx, ry] }];
  }
  if ("r" in shape) {
    const [x, y, w, h, radius] = shape.r;
    return [shape, { r: [120 - x - w, y, w, h, radius] }];
  }
  const mirrored = shape.d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => {
    return `${120 - Number(x)} ${y}`;
  });
  return [shape, { d: mirrored }];
};

/** The body's outline: head, trunk, arms and legs. Not a muscle. */
const BODY: Shape[] = [
  { e: [60, 20, 14, 16] },
  { r: [53, 32, 14, 14, 4] },
  { r: [36, 44, 48, 92, 16] },
  ...pair({ r: [20, 48, 18, 44, 9] }),
  ...pair({ r: [16, 88, 16, 46, 8] }),
  ...pair({ r: [37, 126, 22, 66, 10] }),
  ...pair({ r: [38, 188, 19, 56, 9] }),
];

/** Each muscle's shapes on the front of the body. */
const FRONT: Partial<Record<Muscle, Shape[]>> = {
  neck: [{ r: [55, 34, 10, 11, 3] }],
  traps: pair({ d: "M 54 44 L 42 50 L 54 52 Z" }),
  shoulders: pair({ e: [33, 56, 9, 9] }),
  chest: pair({ r: [42, 52, 17, 20, 7] }),
  biceps: pair({ e: [28, 78, 6, 12] }),
  forearms: pair({ e: [24, 108, 6, 16] }),
  abdominals: [{ r: [49, 76, 22, 40, 7] }],
  abductors: pair({ e: [41, 130, 4, 10] }),
  adductors: pair({ e: [54, 146, 4, 13] }),
  quadriceps: pair({ e: [47, 160, 7, 24] }),
  calves: pair({ e: [47, 214, 5, 18] }),
};

/** Each muscle's shapes on the back of the body. */
const BACK: Partial<Record<Muscle, Shape[]>> = {
  neck: [{ r: [55, 34, 10, 11, 3] }],
  traps: [{ d: "M 60 42 L 42 52 L 60 70 L 78 52 Z" }],
  shoulders: pair({ e: [33, 56, 9, 9] }),
  triceps: pair({ e: [28, 78, 6, 12] }),
  forearms: pair({ e: [24, 108, 6, 16] }),
  lats: pair({ d: "M 42 64 L 52 76 L 52 104 L 44 100 Z" }),
  middle_back: [{ r: [54, 72, 12, 26, 4] }],
  lower_back: [{ r: [50, 102, 20, 18, 6] }],
  abductors: pair({ e: [40, 126, 4, 9] }),
  glutes: pair({ e: [51, 132, 9, 11] }),
  hamstrings: pair({ e: [48, 166, 7, 22] }),
  calves: pair({ e: [48, 210, 7, 17] }),
};

function Drawn({ shape, className }: { shape: Shape; className: string }) {
  if ("e" in shape) {
    const [cx, cy, rx, ry] = shape.e;
    return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} className={className} />;
  }
  if ("r" in shape) {
    const [x, y, width, height, radius] = shape.r;
    return <rect x={x} y={y} width={width} height={height} rx={radius} className={className} />;
  }
  return <path d={shape.d} className={className} />;
}

/** One side of the body, its muscles drawn by how much the exercise works them. */
function Side({
  label,
  muscles,
  primary,
  secondary,
}: {
  label: string;
  muscles: Partial<Record<Muscle, Shape[]>>;
  primary: Muscle[];
  secondary: Muscle[];
}) {
  const classOf = (muscle: Muscle) =>
    primary.includes(muscle)
      ? "fill-accent stroke-accent"
      : secondary.includes(muscle)
        ? "fill-surface stroke-accent"
        : "fill-transparent stroke-rule";
  const width = (muscle: Muscle) =>
    primary.includes(muscle) || secondary.includes(muscle) ? 2 : 1;
  return (
    <figure className="m-0 flex flex-1 flex-col items-center gap-1">
      <svg viewBox="0 0 120 250" className="h-auto w-full max-w-[140px]" aria-hidden="true">
        <g className="fill-surface-sunk stroke-rule-strong" strokeWidth={1.5}>
          {BODY.map((shape, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the shapes are fixed and never move
            <Drawn key={index} shape={shape} className="" />
          ))}
        </g>
        {(Object.entries(muscles) as [Muscle, Shape[]][]).map(([muscle, shapes]) => (
          <g key={muscle} strokeWidth={width(muscle)} strokeLinejoin="round">
            {shapes.map((shape, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the shapes are fixed and never move
              <Drawn key={index} shape={shape} className={classOf(muscle)} />
            ))}
          </g>
        ))}
      </svg>
      <figcaption className="text-footnote text-ink-secondary">{label}</figcaption>
    </figure>
  );
}

/**
 * This project's own drawing of a body, front and back (feature spec §41.2,
 * decision 1): the muscles an exercise mainly works filled in the accent,
 * those it also works outlined in it, the rest a hairline. It is drawn on the
 * phone and needs no connection. The same is always said in words under it,
 * so the drawing is never the only way to know; to a screen reader the
 * drawing is skipped and the words are read.
 */
export function MuscleDiagram({ primary, secondary }: { primary: Muscle[]; secondary: Muscle[] }) {
  const words = t.works(
    primary.map((m) => strings.training.muscles[m]),
    secondary.map((m) => strings.training.muscles[m]),
  );
  return (
    <div>
      <div className="flex justify-center gap-4">
        <Side label={t.diagramFront} muscles={FRONT} primary={primary} secondary={secondary} />
        <Side label={t.diagramBack} muscles={BACK} primary={primary} secondary={secondary} />
      </div>
      <div aria-hidden="true" className="mt-2 flex justify-center gap-4 text-footnote">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-pill border-2 border-accent bg-accent" />
          {t.key.primary}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-pill border-2 border-accent bg-surface" />
          {t.key.secondary}
        </span>
      </div>
      <p className="mt-2 text-subhead">{words}</p>
    </div>
  );
}
