import { Card } from "./Card";
import { DataTable, type Column } from "./DataTable";
import { StatusChip } from "./StatusChip";
import { dateTime, money, qty, statusLabel } from "../lib/format";
import type { TransferPipelineRow } from "../types";

const columns: Column<TransferPipelineRow>[] = [
  { key: "id", header: "Transfer", render: (r) => <span className="mono">TO-{String(r.transfer_order_id).padStart(4, "0")}</span> },
  { key: "route", header: "Route", render: (r) => `${r.from_location} → ${r.to_location}` },
  { key: "status", header: "Status", render: (r) => <StatusChip status={r.status} label={statusLabel(r.status)} /> },
  { key: "carrier", header: "Carrier", render: (r) => r.carrier ?? "—" },
  { key: "tracking", header: "Tracking", render: (r) => <span className="mono">{r.tracking_number ?? "—"}</span> },
  { key: "lines", header: "Lines", align: "right", render: (r) => `${r.lines_fully_received}/${r.product_lines}` },
  { key: "value", header: "Value shipped", align: "right", render: (r) => money(r.value_shipped) },
  { key: "shipped", header: "Shipped", render: (r) => dateTime(r.ship_date) },
  { key: "hours", header: "Hours on road", align: "right", render: (r) => (r.hours_on_road == null ? "—" : qty(r.hours_on_road)) },
  { key: "check", header: "Delivery", render: (r) => <StatusChip status={r.delivery_check} /> },
];

/** Transfers between our own locations (Q6), with carrier, tracking and delivery check. */
export function TransferPipelineTable({
  rows,
  loading = false,
  error = null,
}: {
  rows: TransferPipelineRow[];
  loading?: boolean;
  error?: string | null;
}) {
  return (
    <Card
      title="Transfer pipeline"
      count={rows.length}
      subtitle="Transfers between our locations, with carrier, tracking and delivery check. Supplier deliveries are tracked under Purchase orders."
    >
      <DataTable columns={columns} rows={rows} rowKey={(r) => r.transfer_order_id} loading={loading} error={error} emptyText="No transfers found." />
    </Card>
  );
}
