import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { strings } from "../strings";
import { Button } from "./Button";

/** A button that copies words to the clipboard and says so for a moment. */
export function CopyButton({
  text,
  label,
  full = false,
}: {
  text: string;
  label: string;
  full?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      variant="secondary"
      full={full}
      icon={copied ? <Check aria-hidden="true" size={20} /> : <Copy aria-hidden="true" size={20} />}
      onClick={() => {
        navigator.clipboard?.writeText(text).then(
          () => setCopied(true),
          () => {},
        );
      }}
    >
      <span aria-live="polite">{copied ? strings.common.copied : label}</span>
    </Button>
  );
}
