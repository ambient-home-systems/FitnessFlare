import { useId } from "react";

/**
 * An on and off setting, as iOS draws one: a label on the left, the switch
 * on the right, and a line under it saying what the current setting means.
 * The whole row is the 44 px target.
 */
export function Switch({
  label,
  checked,
  onChange,
  hint,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** What the setting means as it stands. */
  hint?: string;
  disabled?: boolean;
}) {
  const hintId = useId();
  return (
    <div>
      <label className="flex min-h-touch cursor-pointer items-center justify-between gap-3 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40">
        <span className="text-body">{label}</span>
        <input
          type="checkbox"
          role="switch"
          aria-checked={checked}
          checked={checked}
          disabled={disabled}
          aria-describedby={hint ? hintId : undefined}
          onChange={(event) => onChange(event.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="transition-ff relative h-[31px] w-[51px] flex-none rounded-pill border border-rule-strong bg-surface-sunk peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus after:absolute after:top-[2px] after:left-[2px] after:size-[25px] after:rounded-pill after:bg-surface after:shadow-card after:transition-transform peer-checked:after:translate-x-[20px]"
        />
      </label>
      {hint ? (
        <p id={hintId} className="text-footnote text-ink-secondary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
