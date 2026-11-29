import type { ReactNode } from "react";

/**
 * A button for an action that is not connected to the backend yet.
 * It is disabled and shows a "Coming soon" label, so nobody clicks it
 * during a demo and wonders why nothing was saved.
 */
export function ComingSoonButton({
  children,
  variant = "secondary",
  hint = "Coming soon: this action is not connected yet.",
}: {
  children: ReactNode;
  variant?: "primary" | "secondary";
  hint?: string;
}) {
  return (
    <span className="soon-wrap" title={hint}>
      <button className={`btn btn--${variant}`} type="button" disabled aria-disabled="true">
        {children}
      </button>
      <span className="pill pill--soon">Coming soon</span>
    </span>
  );
}
