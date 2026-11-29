import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ClipboardList, Receipt } from "lucide-react";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { PageHeader } from "../components/PageHeader";
import { Card } from "../components/Card";
import { Tabs } from "../components/Tabs";
import { DataTable, type Column } from "../components/DataTable";
import { StatusChip } from "../components/StatusChip";
import { Pagination } from "../components/Pagination";
import { TableSearch, TableSelect } from "../components/TableControls";
import { useTableControls, type SortValue } from "../hooks/useTableControls";
import { AS_OF_DATE } from "../lib/asOf";
import { WorkspaceNote } from "../components/WorkspaceNote";
import { useApp } from "../context/AppContext";
import { money, qty, shortDate, statusLabel } from "../lib/format";
import type { PurchaseBacklogRow, ThreeWayMatchRow } from "../types";

const TABS = [
  { id: "backlog", label: "Open backlog" },
  { id: "match", label: "Three-way match" },
];

type SortPropsFn = (key: string) => { onSort: () => void; sorted: "asc" | "desc" | undefined };
const poNumber = (id: number) => `PO-${String(id).padStart(4, "0")}`;
const uniqueSorted = (values: string[]) => Array.from(new Set(values)).sort();

// ---------- Open backlog (P-1, P-2) ----------
const BACKLOG_SORTERS: Record<string, (r: PurchaseBacklogRow) => SortValue> = {
  po: (r) => r.po_id,
  deliver_to: (r) => r.deliver_to,
  line_status: (r) => r.line_status,
  product: (r) => r.product,
  outstanding: (r) => r.qty_outstanding,
  value: (r) => r.value_outstanding,
  expected: (r) => r.expected_date,
  overdue: (r) => r.days_overdue,
};
const backlogSearch = (r: PurchaseBacklogRow) => `${poNumber(r.po_id)} ${r.po_id} ${r.product} ${r.supplier}`;
const EMPTY_BACKLOG: PurchaseBacklogRow[] = [];

function backlogColumns(sortProps: SortPropsFn): Column<PurchaseBacklogRow>[] {
  // 8 columns: related values share a cell so the table fits without side scrolling.
  return [
    {
      key: "po",
      header: "PO / supplier",
      ...sortProps("po"),
      render: (r) => (
        <div className="cell-stack">
          <span className="cell-title mono">{poNumber(r.po_id)}</span>
          <span className="cell-sub">{r.supplier}</span>
        </div>
      ),
    },
    { key: "deliver_to", header: "Deliver to", ...sortProps("deliver_to"), render: (r) => r.deliver_to },
    {
      key: "line_status",
      header: "Line status",
      ...sortProps("line_status"),
      render: (r) => (
        <div className="cell-stack">
          <StatusChip status={r.line_status} />
          <span className="cell-sub">PO: {statusLabel(r.po_status)}</span>
        </div>
      ),
    },
    {
      key: "product",
      header: "Product",
      ...sortProps("product"),
      render: (r) => (
        <div className="cell-stack">
          <span className="cell-title">{r.product}</span>
          <span className="cell-sub">{r.unit}</span>
        </div>
      ),
    },
    {
      key: "outstanding",
      header: "Outstanding",
      align: "right",
      ...sortProps("outstanding"),
      render: (r) => (
        <div className="cell-stack cell-stack--right">
          <span className="cell-title">{qty(r.qty_outstanding)}</span>
          <span className="cell-sub">
            {qty(r.qty_received)} of {qty(r.quantity_ordered)} received
          </span>
        </div>
      ),
    },
    { key: "value", header: "Value open", align: "right", ...sortProps("value"), render: (r) => money(r.value_outstanding) },
    { key: "expected", header: "Expected", ...sortProps("expected"), render: (r) => shortDate(r.expected_date) },
    {
      key: "overdue",
      header: "Days overdue",
      align: "right",
      ...sortProps("overdue"),
      render: (r) => (r.days_overdue > 0 ? <span className="text-danger">{r.days_overdue}</span> : "—"),
    },
  ];
}

// ---------- Three-way match (P-1, P-3) ----------
/**
 * The ledger check only answers the accounting question: does the value we received
 * equal what was posted to financial_transaction? Receiving progress is already in PO status.
 * (The SQL / core query Q9 keeps its original wording; this only changes how it is shown.)
 */
function ledgerCheck(matchStatus: string) {
  if (matchStatus === "MISMATCH") return "Mismatch";
  if (matchStatus === "Fully matched" || matchStatus === "Partial - matched so far") return "Matched";
  if (matchStatus === "Not received yet") return "No receipts yet";
  return matchStatus; // Cancelled
}
const LEDGER_ORDER: Record<string, number> = { Mismatch: 1, Matched: 2, "No receipts yet": 3, Cancelled: 4 };
const MATCH_SORTERS: Record<string, (r: ThreeWayMatchRow) => SortValue> = {
  po: (r) => r.po_id,
  supplier: (r) => r.supplier,
  deliver_to: (r) => r.deliver_to,
  status: (r) => r.po_status,
  ordered: (r) => r.value_ordered,
  received: (r) => r.value_received,
  ledger: (r) => r.value_posted_to_ledger,
  open: (r) => r.value_still_open,
  match: (r) => LEDGER_ORDER[ledgerCheck(r.match_status)] ?? 5,
};
const matchSearch = (r: ThreeWayMatchRow) => `${poNumber(r.po_id)} ${r.po_id} ${r.supplier}`;
const EMPTY_MATCH: ThreeWayMatchRow[] = [];

function matchColumns(sortProps: SortPropsFn): Column<ThreeWayMatchRow>[] {
  return [
    { key: "po", header: "PO", ...sortProps("po"), render: (r) => <span className="mono">{poNumber(r.po_id)}</span> },
    { key: "supplier", header: "Supplier", ...sortProps("supplier"), render: (r) => r.supplier },
    { key: "deliver_to", header: "Deliver to", ...sortProps("deliver_to"), render: (r) => r.deliver_to },
    { key: "status", header: "PO status", ...sortProps("status"), render: (r) => <StatusChip status={r.po_status} label={statusLabel(r.po_status)} /> },
    { key: "ordered", header: "Ordered", align: "right", ...sortProps("ordered"), render: (r) => money(r.value_ordered) },
    { key: "received", header: "Received", align: "right", ...sortProps("received"), render: (r) => money(r.value_received) },
    { key: "ledger", header: "Posted to ledger", align: "right", ...sortProps("ledger"), render: (r) => money(r.value_posted_to_ledger) },
    { key: "open", header: "Still open", align: "right", ...sortProps("open"), render: (r) => money(r.value_still_open) },
    { key: "match", header: "Ledger check", ...sortProps("match"), render: (r) => <StatusChip status={ledgerCheck(r.match_status)} /> },
  ];
}

function BacklogTab() {
  const q = useApi(() => api.purchaseBacklog(AS_OF_DATE));
  const { scopeName } = useApp();
  // W-1: with one workspace location, only POs delivered there are shown.
  const rows = useMemo(() => {
    const all = q.data ?? EMPTY_BACKLOG;
    return scopeName ? all.filter((r) => r.deliver_to === scopeName) : all;
  }, [q.data, scopeName]);
  const [supplier, setSupplier] = useState("all");
  const [deliverTo, setDeliverTo] = useState("all");
  useEffect(() => setDeliverTo("all"), [scopeName]); // W-1: a new workspace resets this filter
  const [lineStatus, setLineStatus] = useState("all");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const suppliers = useMemo(() => uniqueSorted(rows.map((r) => r.supplier)), [rows]);
  const locations = useMemo(() => uniqueSorted(rows.map((r) => r.deliver_to)), [rows]);
  const overdueCount = useMemo(() => rows.filter((r) => r.days_overdue > 0).length, [rows]);
  const filter = useCallback(
    (r: PurchaseBacklogRow) =>
      (supplier === "all" || r.supplier === supplier) &&
      (deliverTo === "all" || r.deliver_to === deliverTo) &&
      (lineStatus === "all" || r.line_status === lineStatus) &&
      (!overdueOnly || r.days_overdue > 0),
    [supplier, deliverTo, lineStatus, overdueOnly],
  );
  const table = useTableControls(rows, {
    sorters: BACKLOG_SORTERS,
    initialSort: { key: "overdue", dir: "desc" },
    filter,
    searchText: backlogSearch,
    pageSize: 25,
  });
  return (
    <Card
      title="Open purchase order lines"
      count={rows.length}
      subtitle="PO lines we ordered but have not fully received, most overdue first. Main users: purchasing and DC managers."
      actions={<span className="pill pill--neutral">As of {shortDate(AS_OF_DATE)}</span>}
    >
      <div className="toolbar">
        <TableSearch value={table.query} onChange={table.setQuery} placeholder="Search PO, product, supplier…" />
        <TableSelect value={supplier} onChange={setSupplier} options={suppliers} allLabel="All suppliers" ariaLabel="Supplier" />
        {scopeName ? (
          <WorkspaceNote name={scopeName} />
        ) : (
          <TableSelect value={deliverTo} onChange={setDeliverTo} options={locations} allLabel="All destinations" ariaLabel="Deliver to" />
        )}
        <TableSelect value={lineStatus} onChange={setLineStatus} options={["Awaiting delivery", "Partially received"]} allLabel="All line statuses" ariaLabel="Line status" />
        <button
          type="button"
          className={`quick-filter${overdueOnly ? " quick-filter--active" : ""}`}
          aria-pressed={overdueOnly}
          onClick={() => setOverdueOnly((v) => !v)}
        >
          Overdue only
          <span className="quick-filter__count">{overdueCount}</span>
        </button>
      </div>
      <DataTable
        columns={backlogColumns(table.sortProps).filter((c) => !(scopeName && c.key === "deliver_to"))}
        rows={table.rows}
        rowKey={(r) => `${r.po_id}-${r.product}`}
        loading={q.loading}
        error={q.error}
        emptyText={rows.length ? "No lines match these filters." : "No open purchase order lines."}
      />
      <Pagination page={table.page} pageSize={table.pageSize} total={table.total} noun="lines" pageSizes={[10, 25, 50]} onPage={table.setPage} onPageSize={table.setPageSize} />
    </Card>
  );
}

function MatchTab() {
  const q = useApi(() => api.threeWayMatch());
  const { scopeName } = useApp();
  const rows = useMemo(() => {
    const all = q.data ?? EMPTY_MATCH;
    return scopeName ? all.filter((r) => r.deliver_to === scopeName) : all;
  }, [q.data, scopeName]);
  const [result, setResult] = useState("all");
  const [supplier, setSupplier] = useState("all");
  const [deliverTo, setDeliverTo] = useState("all");
  useEffect(() => setDeliverTo("all"), [scopeName]); // W-1: a new workspace resets this filter
  const results = useMemo(() => uniqueSorted(rows.map((r) => ledgerCheck(r.match_status))), [rows]);
  const suppliers = useMemo(() => uniqueSorted(rows.map((r) => r.supplier)), [rows]);
  const locations = useMemo(() => uniqueSorted(rows.map((r) => r.deliver_to)), [rows]);
  const filter = useCallback(
    (r: ThreeWayMatchRow) =>
      (result === "all" || ledgerCheck(r.match_status) === result) &&
      (supplier === "all" || r.supplier === supplier) &&
      (deliverTo === "all" || r.deliver_to === deliverTo),
    [result, supplier, deliverTo],
  );
  const table = useTableControls(rows, {
    sorters: MATCH_SORTERS,
    initialSort: { key: "match", dir: "asc" },
    filter,
    searchText: matchSearch,
    pageSize: 25,
  });
  return (
    <Card
      title="Three-way match"
      count={rows.length}
      subtitle="For each PO, checks that what we ordered, what we received and what was posted to the ledger (financial_transaction) agree. Ledger check shows the result; mismatches come first. Main users: finance and HQ."
    >
      <div className="toolbar">
        <TableSearch value={table.query} onChange={table.setQuery} placeholder="Search PO number or supplier…" />
        <TableSelect value={result} onChange={setResult} options={results} allLabel="All ledger checks" ariaLabel="Ledger check" />
        <TableSelect value={supplier} onChange={setSupplier} options={suppliers} allLabel="All suppliers" ariaLabel="Supplier" />
        {scopeName ? (
          <WorkspaceNote name={scopeName} />
        ) : (
          <TableSelect value={deliverTo} onChange={setDeliverTo} options={locations} allLabel="All destinations" ariaLabel="Deliver to" />
        )}
      </div>
      <DataTable
        columns={matchColumns(table.sortProps).filter((c) => !(scopeName && c.key === "deliver_to"))}
        rows={table.rows}
        rowKey={(r) => r.po_id}
        loading={q.loading}
        error={q.error}
        emptyText={rows.length ? "No purchase orders match these filters." : "No purchase orders found."}
      />
      <Pagination page={table.page} pageSize={table.pageSize} total={table.total} noun="purchase orders" pageSizes={[10, 25, 50]} onPage={table.setPage} onPageSize={table.setPageSize} />
    </Card>
  );
}

export function PurchaseOrdersPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get("tab")) ? (params.get("tab") as string) : "backlog";

  return (
    <>
      <PageHeader
        crumbs={["Operations", "Purchase orders"]}
        title="Purchase orders and Receiving"
        status={
          <span className="status-line">
            <span className="dot dot--ok" /> Open order lines and the receiving match. Supplier scorecard and supply risk are under Reports.
          </span>
        }
        actions={
          <div className="icon-row muted small">
            <ClipboardList size={16} /> <Receipt size={16} />
          </div>
        }
      />
      <Tabs tabs={TABS} active={tab} onChange={(id) => setParams({ tab: id })} />
      {tab === "backlog" ? <BacklogTab /> : null}
      {tab === "match" ? <MatchTab /> : null}
    </>
  );
}
