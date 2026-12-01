import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { strings } from "../strings";

/**
 * A panel that rises from the bottom edge for one short job, such as choosing
 * whose profile to show. It is a modal dialog with the overlay shadow over the
 * scrim: Escape, the close button and a tap outside all close it, and focus
 * returns to what opened it. Ported from Recipeflare. At tablet width it keeps
 * the column's width, centred.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  describedBy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** The id of the words that say what the sheet is for. */
  describedBy?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the click is for the backdrop; a dialog closes on Escape by itself
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      onClose={onClose}
      // A click that lands on the dialog itself, not on its content, is on the backdrop.
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto mb-0 max-h-[88dvh] w-full max-w-[640px] overflow-hidden rounded-t-md bg-surface p-0 text-ink shadow-overlay"
    >
      {open ? (
        <div className="flex max-h-[inherit] flex-col pb-[env(safe-area-inset-bottom)]">
          <div className="flex flex-none items-center justify-between gap-3 py-1 pr-1 pl-4">
            <h2 id={titleId} className="py-2 text-title3 font-bold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={strings.common.close}
              className="transition-ff grid min-h-touch min-w-touch place-items-center rounded-sm text-ink-secondary hover:bg-surface-sunk"
            >
              <X aria-hidden="true" size={24} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}
