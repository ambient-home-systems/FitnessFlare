import { Check } from "lucide-react";
import { useId } from "react";

export type Choice<V extends string> = {
  value: V;
  label: string;
  /** A line under the label: what the choice means. */
  detail?: string;
  /** Listed and not offered, with why. */
  disabled?: string;
};

/**
 * One choice from a short list, as an iOS settings list draws it: a row per
 * option with a line under it, a check on the chosen one. An option that is
 * not offered stays listed, with why, so nothing is hidden. Each row is a
 * radio button at least 44 px tall.
 */
export function ChoiceList<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: readonly Choice<V>[];
  onChange: (value: V) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <ul className="[&>li+li]:border-t [&>li+li]:border-rule">
        {options.map((option) => (
          <li key={option.value}>
            <label className="flex min-h-touch cursor-pointer items-center gap-3 py-2 has-[:disabled]:cursor-not-allowed has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus">
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={option.value === value}
                disabled={Boolean(option.disabled)}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              <span className="min-w-0 flex-1">
                <span className={`block text-body ${option.disabled ? "text-ink-secondary" : ""}`}>
                  {option.label}
                </span>
                {option.detail ? (
                  <span className="block text-footnote text-ink-secondary">{option.detail}</span>
                ) : null}
                {option.disabled ? (
                  <span className="block text-footnote font-semibold text-warn">
                    {option.disabled}
                  </span>
                ) : null}
              </span>
              {option.value === value ? (
                <Check aria-hidden="true" size={22} className="flex-none text-accent" />
              ) : null}
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
