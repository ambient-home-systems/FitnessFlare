import { TriangleAlert } from "lucide-react";
import { type InputHTMLAttributes, type ReactNode, useId } from "react";

/**
 * A field: the sunk fill, the control line around it and control corners
 * (apps/web/DESIGN.md, Inputs). 44 px tall at least, text at body size so
 * that iOS Safari does not zoom in when it is focused.
 */
export const FIELD =
  "transition-ff block min-h-touch w-full rounded-sm border border-rule-strong bg-surface-sunk px-3 text-body text-ink aria-invalid:border-2 read-only:bg-transparent";

/** What is wrong with one field: the notice colours and the warning icon, tied to the box. */
export function FieldProblem({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p
      id={id}
      className="mt-2 flex items-start gap-2 rounded-sm bg-notice px-3 py-2 text-footnote font-semibold text-on-notice"
    >
      <TriangleAlert aria-hidden="true" size={18} className="mt-px flex-none" />
      <span>{children}</span>
    </p>
  );
}

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** A line of help under the box. */
  hint?: string;
  /** What is wrong with what was typed. */
  problem?: string;
};

/** A labelled text box. The label is always shown; there is no placeholder standing in for it. */
export function TextField({
  label,
  value,
  onChange,
  hint,
  problem,
  className = "",
  ...input
}: TextFieldProps) {
  const id = useId();
  const described = problem ? `${id}-problem` : hint ? `${id}-hint` : undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-subhead font-semibold">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={problem ? true : undefined}
        aria-describedby={described}
        className={FIELD}
        {...input}
      />
      {hint && !problem ? (
        <p id={`${id}-hint`} className="mt-1 text-footnote text-ink-secondary">
          {hint}
        </p>
      ) : null}
      {problem ? <FieldProblem id={`${id}-problem`}>{problem}</FieldProblem> : null}
    </div>
  );
}

/** A value shown with its label that cannot be changed here, such as the address an invitation is for. */
export function FixedValue({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="mb-1 text-subhead font-semibold">{label}</p>
      <p className="flex min-h-touch items-center break-all rounded-sm border border-rule px-3 text-body">
        {value}
      </p>
    </div>
  );
}
