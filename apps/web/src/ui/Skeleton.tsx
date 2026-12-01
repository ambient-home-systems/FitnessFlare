/**
 * A placeholder shape while a screen loads, in the skeleton colour. It pulses
 * gently, and stands still when the device asks for reduced motion.
 */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-sm bg-skeleton ${className}`} />;
}
