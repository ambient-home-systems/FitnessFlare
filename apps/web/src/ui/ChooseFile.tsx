import type { ReactNode } from "react";

/** A file input dressed as a button: it opens the iPhone's own chooser, to take a photo or pick a file. */
export function ChooseFile({
  label,
  accept,
  disabled = false,
  children,
  className = "",
  onChoose,
}: {
  label: string;
  accept: string;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
  onChoose: (file: File) => void;
}) {
  return (
    <label
      className={`transition-ff flex min-h-touch cursor-pointer items-center justify-center gap-2 rounded-sm font-semibold text-accent has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus ${className}`}
    >
      <input
        type="file"
        accept={accept}
        aria-label={label}
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onChoose(file);
          event.target.value = "";
        }}
        className="sr-only"
      />
      {children}
    </label>
  );
}
