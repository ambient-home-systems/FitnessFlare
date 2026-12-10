import { useId } from "react";

/**
 * A choice of two to four views, side by side (apps/web/DESIGN.md, Add food):
 * equal parts on the sunk fill, the chosen one a card-coloured pill. Each
 * part is a radio button, 44 px tall.
 */
export function Segmented<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  /** Names the group for assistive technology. */
  label: string;
  value: V;
  /** `spoken` is said in place of a short label, such as "30 days" for "30D". */
  options: readonly { value: V; label: string; spoken?: string }[];
  onChange: (value: V) => void;
}) {
  const name = useId();
  return (
    <fieldset
      className="grid rounded-sm bg-surface-sunk p-0.5"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className={`transition-ff grid min-h-touch cursor-pointer place-items-center rounded-sm px-1 text-center text-subhead font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus ${
            option.value === value ? "bg-surface text-ink shadow-card" : "text-ink-secondary"
          }`}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.spoken ? (
            <>
              <span aria-hidden="true">{option.label}</span>
              <span className="sr-only">{option.spoken}</span>
            </>
          ) : (
            option.label
          )}
        </label>
      ))}
    </fieldset>
  );
}
