import { ChevronDown } from "lucide-react";
import { type SelectHTMLAttributes, useId } from "react";
import { FIELD } from "./Field";

/**
 * A labelled choice from a list, drawn as a field, which opens the iPhone's
 * own picker. The label is always shown.
 */
export function Select({
  label,
  value,
  onChange,
  options,
  className = "",
  ...select
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange"> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-subhead font-semibold">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`${FIELD} appearance-none pr-10`}
          {...select}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          size={20}
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-secondary"
        />
      </div>
    </div>
  );
}
