import { WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { strings } from "../strings";
import { Notice } from "../ui/Notice";

/**
 * The frame of a screen with no navigation: signing in, accepting an
 * invitation, and the passkey prompt straight after signing up. The app's
 * name over the large title, then the cards, in a column narrower than the
 * shell's so that a form never stretches across a tablet.
 */
export function PlainFrame({
  title,
  intro,
  offline,
  children,
  after,
}: {
  title: string;
  /** A line under the title saying what the screen is for. */
  intro?: ReactNode;
  /** The words of the band shown when the device has no connection, or nothing when it has one. */
  offline?: string;
  children: ReactNode;
  /** Something below the column that is not part of the screen, such as the mock controls. */
  after?: ReactNode;
}) {
  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {offline ? (
        <Notice band icon={<WifiOff aria-hidden="true" size={20} />}>
          {offline}
        </Notice>
      ) : null}
      <main id="page" className="mx-auto w-full max-w-[480px] px-3 pt-10 pb-10">
        <p className="px-1 text-subhead font-semibold text-accent">{strings.app.name}</p>
        <h1 className="px-1 text-large font-extrabold tracking-[-0.02em]">{title}</h1>
        {intro ? <div className="mt-2 px-1 text-body text-ink-secondary">{intro}</div> : null}
        <div className="mt-6 flex flex-col gap-3">{children}</div>
        {after}
      </main>
    </div>
  );
}
