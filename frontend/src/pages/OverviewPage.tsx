import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Download,
  Package,
  PackageX,
  Plus,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { PageHeader } from "../components/PageHeader";
import { KpiCard } from "../components/KpiCard";
import { Card } from "../components/Card";
import { DataTable, type Column } from "../components/DataTable";
import { StatusChip } from "../components/StatusChip";
import { WorkspaceNote } from "../components/WorkspaceNote";
import { ComingSoonButton } from "../components/ComingSoonButton";
import { dateTime, money, num, qty, statusLabel, timeOfDay } from "../lib/format";
import type { ActivityItem, InventoryPosition } from "../types";

const ACTIVITY_LABEL: Record<string, string> = {
  RECEIPT: "Goods received",
  SALE: "Store sale",
  TRANSFER_IN: "Transfer received",
  TRANSFER_OUT: "Transfer shipped",
  ADJUSTMENT_IN: "Stock adjusted up",
  ADJUSTMENT_OUT: "Stock adjusted down",
};

function ActivityIcon({ type }: { type: string }) {
  if (type === "RECEIPT") return <ArrowDownLeft size={16} />;
  if (type === "SALE") return <ShoppingBag size={16} />;
  if (type.startsWith("TRANSFER")) return <ArrowLeftRight size={16} />;
  return <ArrowUpRight size={16} />;
}

function activityDetail(item: ActivityItem) {
  const ref = item.reference_id ? ` · ref ${item.reference_id}` : "";
  return `${item.product} · ${qty(item.quantity)} ${item.unit} at ${item.location}${ref}`;
}

/** O-1: the short "lowest stock" list that replaces the full inventory table on Overview. */
const lowestColumns: Column<InventoryPosition>[] = [
  {
    key: "product",
    header: "Product",
    render: (r) => (
      <div className="cell-stack">
        <span className="cell-title">{r.product}</span>
        <span className="cell-sub">{r.sku}</span>
      </div>
    ),
  },
  { key: "location", header: "Location", render: (r) => r.location },
  {
    key: "on_hand",
    header: "On hand",
    align: "right",
    render: (r) => (
      <div className="cell-stack cell-stack--right">
        <span className="cell-title">
          {qty(r.quantity_on_hand)} <span className="cell-unit">{r.unit === "EA" ? "units" : r.unit}</span>
        </span>
        <span className="cell-sub">Min. {qty(r.reorder_point)}</span>
      </div>
    ),
  },
  { key: "status", header: "Status", render: (r) => <StatusChip status={r.stock_status} label={statusLabel(r.stock_status)} /> },
];

export function OverviewPage() {
  const { overview, scopedInventory, activity, locations, scope, scopeName, syncedAt, loading, error } = useApp();

  const scopeLabel =
    scope === "all" ? "all locations" : (locations.find((l) => l.location_id === scope)?.name ?? "this location");

  const low = scopedInventory.filter((r) => r.stock_status === "LOW_STOCK").length;
  const out = scopedInventory.filter((r) => r.stock_status === "OUT_OF_STOCK").length;
  const value = scopedInventory.reduce((sum, r) => sum + r.value_at_cost, 0);
  const units = scopedInventory.reduce((sum, r) => sum + r.quantity_on_hand, 0);
  const products = new Set(scopedInventory.map((r) => r.product_id)).size;
  const categories = new Set(scopedInventory.map((r) => r.department)).size;
  // Top 5 stock records at or below their reorder point, most urgent first (on hand ÷ reorder point).
  const lowest = scopedInventory
    .filter((r) => r.stock_status !== "IN_STOCK")
    .sort((a, b) => a.quantity_on_hand / Math.max(a.reorder_point, 1) - b.quantity_on_hand / Math.max(b.reorder_point, 1))
    .slice(0, 5);

  return (
    <>
      <PageHeader
        crumbs={["Operations", "Overview"]}
        title="Overview"
        status={
          error ? (
            <span className="status-line status-line--error">
              <span className="dot dot--danger" /> {error}
            </span>
          ) : (
            <span className="status-line">
              <span className="dot dot--ok" />
              {loading ? "Syncing with OneStock API…" : `Everything up to date. Last synced today at ${timeOfDay(syncedAt)}.`}
            </span>
          )
        }
        actions={
          <>
            <ComingSoonButton hint="Coming soon: receiving goods against a PO is not connected yet.">
              <Download size={16} /> Receive goods · Select PO
            </ComingSoonButton>
            <ComingSoonButton variant="primary" hint="Coming soon: recording a store sale is not connected yet.">
              <Plus size={16} /> Record store sale
            </ComingSoonButton>
          </>
        }
      />

      <section className="kpi-grid">
        <KpiCard
          icon={<Package size={18} />}
          label="Total products"
          value={num(scope === "all" ? (overview?.total_products ?? products) : products)}
          sub={`Across ${scope === "all" ? (overview?.categories ?? categories) : categories} categories`}
          aside={<span>{num(products)} stocked</span>}
        />
        <KpiCard
          icon={<Wallet size={18} />}
          label="Inventory value"
          value={money(value, 0)}
          sub="At current cost price"
          aside={<span>{num(Math.round(units))} units on hand</span>}
        />
        <KpiCard
          icon={<AlertTriangle size={18} />}
          label="Low stock"
          value={num(low)}
          sub="Below reorder point"
          tone={low > 0 ? "warn" : "default"}
          aside={
            <Link to="/reorder" className="link">
              Review items <ArrowRight size={14} />
            </Link>
          }
        />
        <KpiCard
          icon={<PackageX size={18} />}
          label="Out of stock"
          value={num(out)}
          sub="Replenishment needed"
          tone={out > 0 ? "danger" : "default"}
          aside={
            <Link to="/inventory?status=OUT_OF_STOCK" className="link">
              View products <ArrowRight size={14} />
            </Link>
          }
        />
      </section>

      <Card
        title="Lowest stock"
        subtitle={`Up to 5 stock records closest to running out across ${scopeLabel}, most urgent first (on hand ÷ reorder point).`}
        actions={
          <>
            {scopeName ? <WorkspaceNote name={scopeName} /> : null}
            <Link to="/inventory?status=LOW_STOCK" className="link">
              View all low stock in Inventory <ArrowRight size={14} />
            </Link>
          </>
        }
      >
        <DataTable columns={scopeName ? lowestColumns.filter((c) => c.key !== "location") : lowestColumns} rows={lowest} rowKey={(r) => r.inventory_id} loading={loading} emptyText="Nothing is below its reorder point." />
      </Card>

      <section className="two-col">
        <Card tone="beige" className="reorder-attention">
          <h3 className="card__title card__title--icon">
            <PackageX size={18} /> Reorder attention
          </h3>
          <p className="muted">
            {low} products are running low and {out} are out of stock across {scopeLabel}. Create a purchase order from
            the alert to replenish stock.
          </p>
          <div className="reorder-attention__footer">
            <ComingSoonButton hint="Coming soon: creating a purchase order from an alert is not connected yet.">
              <ArrowUpRight size={16} /> Create PO from alert
            </ComingSoonButton>
            <span className="muted small">{low + out} items need attention</span>
          </div>
        </Card>

        <Card
          title="Recent activity"
          actions={
            <Link to="/network" className="link">
              View transfers <ArrowRight size={14} />
            </Link>
          }
        >
          <ul className="activity">
            {activity.length === 0 ? <li className="muted">No stock movements recorded yet.</li> : null}
            {activity.slice(0, 6).map((item) => (
              <li key={item.movement_id} className="activity__row">
                <span className={`activity__icon activity__icon--${item.direction.toLowerCase()}`}>
                  <ActivityIcon type={item.movement_type} />
                </span>
                <span className="activity__label">{ACTIVITY_LABEL[item.movement_type] ?? item.movement_type}</span>
                <span className="activity__detail">{activityDetail(item)}</span>
                <span className="activity__time">{dateTime(item.movement_date)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </>
  );
}
