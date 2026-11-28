import { useMemo } from "react";
import { AlertTriangle, PackageX, Truck, Wallet } from "lucide-react";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { useApp } from "../context/AppContext";
import { PageHeader } from "../components/PageHeader";
import { KpiCard } from "../components/KpiCard";
import { Card } from "../components/Card";
import { DataTable, type Column } from "../components/DataTable";
import { StatusChip } from "../components/StatusChip";
import { money, num, qty } from "../lib/format";
import type { ReplenishmentRecommendation } from "../types";

/** One row of the merged table: the Q2 recommendation plus SKU and unit cost from inventory. */
type ReorderRow = ReplenishmentRecommendation & { sku: string | null; unit_cost: number | null };

const columns: Column<ReorderRow>[] = [
  { key: "location", header: "Location", render: (r) => r.location },
  {
    key: "product",
    header: "Product",
    render: (r) => (
      <div className="cell-stack">
        <span className="cell-title">{r.product}</span>
        <span className="cell-sub">
          {r.sku ?? "—"} · {r.unit}
        </span>
      </div>
    ),
  },
  {
    key: "on_hand",
    header: "On hand",
    align: "right",
    render: (r) => (
      <div className="cell-stack cell-stack--right">
        <span className="cell-title">{qty(r.quantity_on_hand)}</span>
        <span className="cell-sub">Min. {qty(r.reorder_point)}</span>
      </div>
    ),
  },
  { key: "inbound", header: "Inbound", align: "right", render: (r) => qty(r.inbound) },
  { key: "action", header: "Recommended", render: (r) => <StatusChip status={r.recommended_action} /> },
  { key: "suggested", header: "Suggested qty", align: "right", render: (r) => qty(r.suggested_qty) },
  { key: "supplier", header: "Preferred supplier", render: (r) => r.preferred_supplier ?? "—" },
  { key: "unit_cost", header: "Unit cost", align: "right", render: (r) => (r.unit_cost == null ? "—" : money(r.unit_cost)) },
  {
    key: "cost",
    header: "Est. cost",
    align: "right",
    render: (r) => (r.est_purchase_cost == null ? "—" : money(r.est_purchase_cost)),
  },
];

export function ReorderAlertsPage() {
  const { scopedInventory, scope, locations } = useApp();
  const recs = useApi(() => api.replenishments());

  const scopeName = scope === "all" ? null : (locations.find((l) => l.location_id === scope)?.name ?? null);
  const scopedRecs = useMemo(() => {
    const rows = recs.data ?? [];
    return scopeName ? rows.filter((r) => r.location === scopeName) : rows;
  }, [recs.data, scopeName]);

  // Add SKU and unit cost from inventory (product names are unique, so location + product finds the row).
  const rows = useMemo<ReorderRow[]>(() => {
    const byKey = new Map(scopedInventory.map((i) => [`${i.location}|${i.product}`, i]));
    return scopedRecs.map((r) => {
      const inv = byKey.get(`${r.location}|${r.product}`);
      return { ...r, sku: inv?.sku ?? null, unit_cost: inv?.unit_cost ?? null };
    });
  }, [scopedRecs, scopedInventory]);

  const attention = useMemo(
    () =>
      scopedInventory
        .filter((r) => r.stock_status !== "IN_STOCK")
        .sort((a, b) => a.quantity_on_hand / a.reorder_point - b.quantity_on_hand / b.reorder_point),
    [scopedInventory],
  );
  const low = attention.filter((r) => r.stock_status === "LOW_STOCK").length;
  const out = attention.filter((r) => r.stock_status === "OUT_OF_STOCK").length;
  const inbound = scopedRecs.reduce((s, r) => s + r.inbound, 0);
  const estCost = scopedRecs.reduce((s, r) => s + (r.est_purchase_cost ?? 0), 0);

  return (
    <>
      <PageHeader
        crumbs={["Operations", "Reorder alerts"]}
        title="Reorder alerts"
        status={
          <span className="status-line">
            <span className={`dot ${attention.length ? "dot--warn" : "dot--ok"}`} />
            {attention.length} positions at or below their reorder point
          </span>
        }
      />

      <section className="kpi-grid">
        <KpiCard icon={<AlertTriangle size={18} />} label="Low stock" value={num(low)} sub="Below reorder point" tone={low ? "warn" : "default"} />
        <KpiCard icon={<PackageX size={18} />} label="Out of stock" value={num(out)} sub="Zero on hand" tone={out ? "danger" : "default"} />
        <KpiCard icon={<Truck size={18} />} label="Inbound already ordered" value={qty(inbound)} sub="Units on open POs" />
        <KpiCard icon={<Wallet size={18} />} label="Estimated purchase cost" value={money(estCost, 0)} sub="For recommended buys" />
      </section>

      <Card
        title="Replenishment recommendations"
        count={rows.length}
        subtitle="Every position at or below its reorder point, with what to do next: covered by inbound stock, transfer from a DC, or create a purchase order."
      >
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => `${r.location}-${r.product}`}
          loading={recs.loading}
          error={recs.error}
          emptyText="Every position is above its reorder point."
        />
      </Card>
    </>
  );
}
