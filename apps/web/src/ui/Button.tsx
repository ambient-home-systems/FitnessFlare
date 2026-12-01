import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";

export type ButtonVariant = "primary" | "secondary" | "plain" | "danger";

/**
 * The four kinds of button (apps/web/DESIGN.md, Buttons). Primary is the one
 * main action on a screen, in the accent. Secondary is an outlined
 * alternative. Plain is accent text with no edge, for a lesser action such as
 * "Not now". Danger only deletes or removes. Each is at least 44 by 44 px.
 */
export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-press active:bg-accent-press",
  secondary:
    "border border-rule-strong bg-transparent text-accent hover:bg-surface-sunk active:bg-surface-sunk",
  plain: "bg-transparent text-accent hover:bg-surface-sunk active:bg-surface-sunk",
  danger: "bg-danger text-on-danger hover:bg-danger-press active:bg-danger-press",
};

export const BUTTON_BASE =
  "transition-ff inline-flex min-h-touch min-w-touch items-center justify-center gap-2 rounded-sm px-4 py-2 text-center text-body leading-tight font-semibold no-underline disabled:cursor-not-allowed disabled:opacity-40";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  icon?: ReactNode;
  /** Shows that the press is being worked on, with these words, and blocks further presses. */
  busy?: string | false;
  /** Fills the width of what holds it. */
  full?: boolean;
  ref?: Ref<HTMLButtonElement>;
};

export function Button({
  variant = "primary",
  icon,
  busy = false,
  full = false,
  disabled,
  children,
  className = "",
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || Boolean(busy)}
      aria-busy={busy ? true : undefined}
      className={`${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${full ? "w-full" : ""} ${className}`}
      {...rest}
    >
      {busy ? <LoaderCircle aria-hidden="true" size={20} className="animate-spin" /> : icon}
      <span>{busy || children}</span>
    </button>
  );
}
