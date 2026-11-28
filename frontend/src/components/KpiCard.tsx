import type { ReactNode } from "react";

export function KpiCard({
  icon,
  label,
  value,
  sub,
  aside,
  tone = "default",
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  sub?: string;
  aside?: ReactNode;
  tone?: "default" | "warn" | "danger";
  /** Optional explanation shown when hovering the card. */
  hint?: string;
}) {
  return (
    <article className={`kpi kpi--${tone}`} title={hint}>
      <div className="kpi__top">
        <span className="kpi__label">{label}</span>
        <span className="kpi__icon">{icon}</span>
      </div>
      <div className="kpi__value">{value}</div>
      <div className="kpi__foot">
        <span>{sub}</span>
        {aside ? <span className="kpi__aside">{aside}</span> : null}
      </div>
    </article>
  );
}
