import { Share } from "lucide-react";
import { strings } from "../strings";
import { Button } from "./Button";
import { CopyButton } from "./CopyButton";

/** Whether this browser can hand a link to the iPhone's share sheet. */
function canShare(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

/**
 * A link for the owner or an admin to pass on by hand, such as an invitation
 * (T0.16): the link itself, selectable, then the share sheet where the phone
 * has one (Messages, Mail, AirDrop), and copying.
 */
export function ShareLink({ link, label }: { link: string; label: string }) {
  return (
    <div>
      <p className="mb-1 text-subhead font-semibold">{label}</p>
      <p className="rounded-sm bg-surface-sunk px-3 py-3 font-mono text-footnote break-all select-all">
        {link}
      </p>
      <div className="mt-3 flex flex-col gap-3">
        {canShare() ? (
          <Button
            full
            icon={<Share aria-hidden="true" size={20} />}
            onClick={() => {
              void navigator.share({ url: link }).catch(() => {});
            }}
          >
            {strings.share.share}
          </Button>
        ) : null}
        <CopyButton text={link} label={strings.share.copy} full />
      </div>
    </div>
  );
}
