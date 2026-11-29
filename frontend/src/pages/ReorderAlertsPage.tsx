import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, PackageX, Truck, Wallet } from "lucide-react";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { useApp } from "../context/AppContext";
import { PageHeader } from "../components/PageHeader";
import { KpiCard } from "../components/KpiCard";
import { Card } from "../components/Card";
import { DataTable, type Column } from "../components/DataTable";
import { StatusChip } from "../components/StatusChip";
import { Pagination } from "../components/Pagination";
import { TableSearch, TableSelect } from "../components/TableControls";
import { WorkspaceNote } from "../components/WorkspaceNote";
import { useTableControls, type SortValue } from "../hooks/useTableControls";
import { money, num, qty } from "../lib/format";
import type { ReplenishmentRecommendation } from "../types";

/** One row of the merged table: the Q2 recommendation plus SKU and unit cost from inventory. */
type ReorderRow = ReplenishmentRecommendation & { sku: string | null; unit_cost: number | null };

/** Recommended actions, grouped for the quick filter buttons. */
type ActionGroup = "all" | "TRANSFER" | "CREATE_PO" | "COVERED";
const ACTION_FILTERS: { id: ActionGroup; label: string }[] = [
  { id: "all", label: "All" },
  { id: "TRANSFER", label: "Transfer" },
  { id: "CREATE_PO", label: "Create PO" },
  { id: "COVERED", label: "Covered" },
];
function actionGroup(action: string): ActionGroup {
  if (action.startsWith("Transfer")) return "TRANSFER";
  if (action === "Create PO") return "CREATE_PO";
  if (action.startsWith("Covered")) return "COVERED";
  return "all";
}

/** How on hand compares with the reorder point: lower = more urgent. */
const urgency = (r: ReorderRow) => (r.reorder_point > 0 ? r.quantity_on_hand / r.reorder_point : r.quantity_on_hand);

/** What a row can be found by in the search box. */
const searchText = (r: ReorderRow) => `${r.product} ${r.sku ?? ""} ${r.location} ${r.preferred_supplier ?? ""}`;

/** What each column sorts by. "On hand" sorts by urgency (on hand ÷ reorder point). */
const SORTERS: Record<string, (r: ReorderRow) => SortValue> = {
  location: (r) => r.location,
  product: (r) => r.product,
  on_hand: urgency,
  inbound: (r) => r.inbound,
  action: (r) => r.recommended_action,
  suggested: (r) => r.suggested_qty,
  supplier: (r) => r.preferred_supplier,
  unit_cost: (r) => r.unit_cost,
  cost: (r) => r.est_purchase_cost,
};

function buildColumns(sortProps: (key: string) => Pick<Column<ReorderRow>, "onSort" | "sorted">): Column<ReorderRow>[] {
  return [
    { key: "location", header: "Location", ...sortProps("location"), render: (r) => r.location },
    {
      key: "product",
      header: "Product",
      ...sortProps("product"),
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
      ...sortProps("on_hand"),
      render: (r) => (
        <div className="cell-stack cell-stack--right">
          <span className="cell-title">{qty(r.quantity_on_hand)}</span>
          <span className="cell-sub">Min. {qty(r.reorder_point)}</span>
        </div>
      ),
    },
    { key: "inbound", header: "Inbound", align: "right", ...sortProps("inbound"), render: (r) => qty(r.inbound) },
    { key: "action", header: "Recommended", ...sortProps("action"), render: (r) => <StatusChip status={r.recommended_action} /> },
    { key: "suggested", header: "Suggested qty", align: "right", ...sortProps("suggested"), render: (r) => qty(r.suggested_qty) },
    { key: "supplier", header: "Preferred supplier", ...sortProps("supplier"), render: (r) => r.preferred_supplier ?? "—" },
    {
      key: "unit_cost",
      header: "Unit cost",
      align: "right",
      ...sortProps("unit_cost"),
      render: (r) => (r.unit_cost == null ? "—" : money(r.unit_cost)),
    },
    {
      key: "cost",
      header: "Est. cost",
      align: "right",
      ...sortProps("cost"),
      render: (r) => (r.est_purchase_cost == null ? "—" : money(r.est_purchase_cost)),
    },
  ];
}

export function ReorderAlertsPage() {
  const { scopedInventory, scopeName } = useApp();
  const recs = useApi(() => api.replenishments());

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

  // R-2: quick filter by recommended action + location filter, most urgent first by default.
  const [action, setAction] = useState<ActionGroup>("all");
  const [location, setLocation] = useState("all");
  useEffect(() => setLocation("all"), [scopeName]); // a new workspace resets the screen's location filter

  const locationOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.location))).sort(), [rows]);
  const inLocation = useMemo(() => rows.filter((r) => location === "all" || r.location === location), [rows, location]);
  const actionCounts = useMemo(() => {
    const counts: Record<ActionGroup, number> = { all: inLocation.length, TRANSFER: 0, CREATE_PO: 0, COVERED: 0 };
    inLocation.forEach((r) => {
      const g = actionGroup(r.recommended_action);
      if (g !== "all") counts[g] += 1;
    });
    return counts;
  }, [inLocation]);

  const filter = useCallback((r: ReorderRow) => action === "all" || actionGroup(r.recommended_action) === action, [action]);
  const table = useTableControls(inLocation, { sorters: SORTERS, initialSort: { key: "on_hand", dir: "asc" }, filter, searchText, pageSize: 10 });
  // W-1: one workspace location means every row is that location, so its column is hidden.
  const columns = buildColumns(table.sortProps).filter((c) => !(scopeName && c.key === "location"));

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
            {attention.length} stock records at or below their reorder point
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
        subtitle="Every stock record at or below its reorder point, with what to do next. Most urgent first (on hand ÷ reorder point); click a column to sort."
      >
        <div className="toolbar">
          <div className="quick-filters" role="group" aria-label="Filter by recommended action">
            {ACTION_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`quick-filter${action === f.id ? " quick-filter--active" : ""}`}
                aria-pressed={action === f.id}
                onClick={() => setAction(f.id)}
              >
                {f.label}
                <span className="quick-filter__count">{actionCounts[f.id]}</span>
              </button>
            ))}
          </div>
          <span className="toolbar__spacer" />
          <TableSearch value={table.query} onChange={table.setQuery} placeholder="Search product, SKU or supplier…" />
          {scopeName ? (
            <WorkspaceNote name={scopeName} />
          ) : (
            <TableSelect value={location} onChange={setLocation} options={locationOptions} allLabel="All locations" ariaLabel="Location" />
          )}
        </div>
        <DataTable
          columns={columns}
          rows={table.rows}
          rowKey={(r) => `${r.location}-${r.product}`}
          loading={recs.loading}
          error={recs.error}
          emptyText={rows.length ? "No stock records match these filters." : "Every stock record is above its reorder point."}
        />
        <Pagination
          page={table.page}
          pageSize={table.pageSize}
          total={table.total}
          noun="stock records"
          pageSizes={[10, 25, 50]}
          onPage={table.setPage}
          onPageSize={table.setPageSize}
        />
      </Card>
    </>
  );
}
