/**
 * A member's initial in a 34 px accent circle. Drawn small; whatever holds it
 * gives it a 44 px target.
 */
export function ProfileInitial({ name }: { name: string }) {
  const initial = Array.from(name.trim())[0]?.toLocaleUpperCase() ?? "?";
  return (
    <span
      aria-hidden="true"
      className="grid size-[34px] flex-none place-items-center rounded-pill bg-accent text-subhead font-bold text-on-accent"
    >
      {initial}
    </span>
  );
}
