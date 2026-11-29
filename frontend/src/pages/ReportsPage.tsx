import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { PageHeader } from "../components/PageHeader";
import { Card } from "../components/Card";
import { Tabs } from "../components/Tabs";
import { DataTable, type Column } from "../components/DataTable";
import { Pagination } from "../components/Pagination";
import { StatusChip } from "../components/StatusChip";
import { AllLocationsNote } from "../components/WorkspaceNote";
import { TableSearch, TableSelect } from "../components/TableControls";
import { useTableControls, type SortValue } from "../hooks/useTableControls";
import { money, num, pct, qty, shortDate } from "../lib/format";
import { AS_OF_DATE } from "../lib/asOf";
import type { AgingStockRow, NetworkPositionRow, SellThroughRow, SupplierScorecardRow, SupplyRiskRow } from "../types";

type SortPropsFn = (key: string) => { onSort: () => void; sorted: "asc" | "desc" | undefined };
// Stable empty list so the table does not re-sort on every render while data loads.
const EMPTY_NETWORK: NetworkPositionRow[] = [];

const TABS = [
  { id: "network-position", label: "Network position" },
  { id: "aging-stock", label: "Aging stock" },
  { id: "sell-through", label: "Store sell-through" },
  { id: "scorecard", label: "Supplier scorecard" },
  { id: "risk", label: "Supply risk" },
];

// RR-1: every product, with search, store-coverage filter, sorting and paging.
const NETWORK_SORTERS: Record<string, (r: NetworkPositionRow) => SortValue> = {
  product: (r) => r.product,
  dc: (r) => r.dc_on_hand,
  store: (r) => r.store_on_hand,
  transit: (r) => r.in_transit,
  total: (r) => r.network_total,
  value: (r) => r.network_value,
  stores: (r) => r.stores_stocking_it,
};
const networkSearch = (r: NetworkPositionRow) => r.product;

function networkColumns(sortProps: SortPropsFn): Column<NetworkPositionRow>[] {
  return [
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
    { key: "dc", header: "DC on hand", align: "right", ...sortProps("dc"), render: (r) => qty(r.dc_on_hand) },
    { key: "store", header: "Store on hand", align: "right", ...sortProps("store"), render: (r) => qty(r.store_on_hand) },
    { key: "transit", header: "In transit", align: "right", ...sortProps("transit"), render: (r) => qty(r.in_transit) },
    { key: "total", header: "Network total", align: "right", ...sortProps("total"), render: (r) => qty(r.network_total) },
    { key: "value", header: "Network value", align: "right", ...sortProps("value"), render: (r) => money(r.network_value) },
    { key: "stores", header: "Stores stocking", align: "right", ...sortProps("stores"), render: (r) => num(r.stores_stocking_it) },
  ];
}

// RR-2: every idle stock record, oldest first, with the as-of date shown.
const AGING_SORTERS: Record<string, (r: AgingStockRow) => SortValue> = {
  location: (r) => r.location,
  product: (r) => r.product,
  qty: (r) => r.quantity_on_hand,
  received: (r) => r.last_received,
  sent: (r) => r.last_sent_or_sold,
  days: (r) => r.days_without_movement,
  value: (r) => r.value_at_cost,
  share: (r) => r.pct_of_network_value,
};
const agingSearch = (r: AgingStockRow) => `${r.product} ${r.location}`;
const EMPTY_AGING: AgingStockRow[] = [];

function agingColumns(sortProps: SortPropsFn): Column<AgingStockRow>[] {
  return [
    { key: "location", header: "Location", ...sortProps("location"), render: (r) => r.location },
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
    { key: "qty", header: "On hand", align: "right", ...sortProps("qty"), render: (r) => qty(r.quantity_on_hand) },
    { key: "received", header: "Last received", ...sortProps("received"), render: (r) => shortDate(r.last_received) },
    { key: "sent", header: "Last sent or sold", ...sortProps("sent"), render: (r) => shortDate(r.last_sent_or_sold) },
    {
      key: "days",
      header: "Days idle",
      align: "right",
      ...sortProps("days"),
      render: (r) => <span className={r.days_without_movement >= 45 ? "text-danger" : ""}>{num(r.days_without_movement)}</span>,
    },
    { key: "value", header: "Value at cost", align: "right", ...sortProps("value"), render: (r) => money(r.value_at_cost) },
    { key: "share", header: "Share of network", align: "right", ...sortProps("share"), render: (r) => pct(r.pct_of_network_value) },
  ];
}

// RR-6: sell-through per store and product, with search, store filter and sorting.
const SELL_SORTERS: Record<string, (r: SellThroughRow) => SortValue> = {
  store: (r) => r.store,
  product: (r) => r.product,
  in: (r) => r.units_in,
  sold: (r) => r.units_sold,
  pct: (r) => r.sell_through_pct,
  onhand: (r) => r.quantity_on_hand,
  revenue: (r) => r.revenue,
};
const sellSearch = (r: SellThroughRow) => `${r.product} ${r.store}`;
const EMPTY_SELL: SellThroughRow[] = [];

function sellColumns(sortProps: SortPropsFn): Column<SellThroughRow>[] {
  return [
    { key: "store", header: "Store", ...sortProps("store"), render: (r) => r.store },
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
    { key: "in", header: "Units in", align: "right", ...sortProps("in"), render: (r) => qty(r.units_in) },
    { key: "sold", header: "Units sold", align: "right", ...sortProps("sold"), render: (r) => qty(r.units_sold) },
    { key: "pct", header: "Sell-through", align: "right", ...sortProps("pct"), render: (r) => pct(r.sell_through_pct) },
    { key: "onhand", header: "On hand", align: "right", ...sortProps("onhand"), render: (r) => qty(r.quantity_on_hand) },
    { key: "revenue", header: "Revenue", align: "right", ...sortProps("revenue"), render: (r) => money(r.revenue) },
  ];
}

// RR-4: supplier scorecard (moved from Purchase orders). Worst rating first by default.
const RATING_ORDER: Record<string, number> = { "Act now": 0, Watch: 1, Reliable: 2 };
const SCORECARD_SORTERS: Record<string, (r: SupplierScorecardRow) => SortValue> = {
  supplier: (r) => r.supplier,
  rating: (r) => RATING_ORDER[r.rating] ?? 9,
  due: (r) => r.pos_due,
  delivered: (r) => r.pos_delivered,
  on_time: (r) => r.on_time_pct,
  fill: (r) => r.fill_rate_pct,
  promised: (r) => r.promised_lead_days,
  actual: (r) => r.actual_lead_days,
  late: (r) => r.avg_days_late,
};
const scorecardSearch = (r: SupplierScorecardRow) => r.supplier;
const EMPTY_SCORECARD: SupplierScorecardRow[] = [];

function scorecardColumns(sortProps: SortPropsFn): Column<SupplierScorecardRow>[] {
  return [
    { key: "supplier", header: "Supplier", ...sortProps("supplier"), render: (r) => r.supplier },
    { key: "rating", header: "Rating", ...sortProps("rating"), render: (r) => <StatusChip status={r.rating} /> },
    { key: "due", header: "POs due", align: "right", ...sortProps("due"), render: (r) => num(r.pos_due) },
    { key: "delivered", header: "Delivered", align: "right", ...sortProps("delivered"), render: (r) => num(r.pos_delivered) },
    { key: "on_time", header: "On time", align: "right", ...sortProps("on_time"), render: (r) => pct(r.on_time_pct) },
    { key: "fill", header: "Fill rate", align: "right", ...sortProps("fill"), render: (r) => pct(r.fill_rate_pct) },
    { key: "promised", header: "Promised lead", align: "right", ...sortProps("promised"), render: (r) => `${qty(r.promised_lead_days)} d` },
    { key: "actual", header: "Actual lead", align: "right", ...sortProps("actual"), render: (r) => (r.actual_lead_days == null ? "—" : `${qty(r.actual_lead_days)} d`) },
    { key: "late", header: "Avg days late", align: "right", ...sortProps("late"), render: (r) => (r.avg_days_late == null ? "—" : qty(r.avg_days_late)) },
  ];
}

// RR-5: supply risk for every purchased product (moved from Purchase orders, no 15-row limit).
function riskGroup(level: string) {
  if (level.startsWith("High")) return "High";
  if (level.startsWith("Medium")) return "Medium";
  return "Low";
}
const RISK_ORDER: Record<string, number> = { High: 0, Medium: 1, Low: 2 };
const RISK_SORTERS: Record<string, (r: SupplyRiskRow) => SortValue> = {
  product: (r) => r.product,
  risk: (r) => RISK_ORDER[riskGroup(r.risk_level)],
  preferred: (r) => r.preferred_supplier,
  backup: (r) => r.backup_supplier,
  premium: (r) => r.backup_premium_pct,
  lead: (r) => r.backup_extra_lead_days,
  candidates: (r) => r.backup_candidates_in_dept,
  spend: (r) => r.received_spend,
};
const riskSearch = (r: SupplyRiskRow) => `${r.product} ${r.department} ${r.preferred_supplier} ${r.backup_supplier}`;
const EMPTY_RISK: SupplyRiskRow[] = [];

function riskColumns(sortProps: SortPropsFn): Column<SupplyRiskRow>[] {
  return [
    {
      key: "product",
      header: "Product",
      ...sortProps("product"),
      render: (r) => (
        <div className="cell-stack">
          <span className="cell-title">{r.product}</span>
          <span className="cell-sub">{r.department}</span>
        </div>
      ),
    },
    { key: "risk", header: "Risk", ...sortProps("risk"), render: (r) => <StatusChip status={r.risk_level} /> },
    { key: "preferred", header: "Preferred supplier", ...sortProps("preferred"), render: (r) => r.preferred_supplier },
    { key: "backup", header: "Backup supplier", ...sortProps("backup"), render: (r) => r.backup_supplier },
    { key: "premium", header: "Backup premium", align: "right", ...sortProps("premium"), render: (r) => (r.backup_premium_pct == null ? "—" : pct(r.backup_premium_pct)) },
    { key: "lead", header: "Extra lead days", align: "right", ...sortProps("lead"), render: (r) => (r.backup_extra_lead_days == null ? "—" : num(r.backup_extra_lead_days)) },
    { key: "candidates", header: "Candidates in dept", align: "right", ...sortProps("candidates"), render: (r) => (r.backup_candidates_in_dept == null ? "—" : num(r.backup_candidates_in_dept)) },
    { key: "spend", header: "Received spend", align: "right", ...sortProps("spend"), render: (r) => money(r.received_spend) },
  ];
}

function NetworkTab() {
  const q = useApi(() => api.networkPosition());
  const [coverage, setCoverage] = useState("all");
  const filter = useCallback(
    (r: NetworkPositionRow) =>
      coverage === "all" || (coverage === "none" ? r.stores_stocking_it === 0 : r.stores_stocking_it > 0),
    [coverage],
  );
  const table = useTableControls(q.data ?? EMPTY_NETWORK, {
    sorters: NETWORK_SORTERS,
    initialSort: { key: "value", dir: "desc" },
    filter,
    searchText: networkSearch,
    pageSize: 25,
  });
  return (
    <Card title="Network inventory position" count={q.data?.length} subtitle="Where each product sits across DCs, stores and in-transit stock, highest network value first.">
      <div className="toolbar">
        <TableSearch value={table.query} onChange={table.setQuery} placeholder="Search product…" />
        <TableSelect
          value={coverage}
          onChange={setCoverage}
          options={[
            { value: "none", label: "Not in any store yet" },
            { value: "some", label: "In at least one store" },
          ]}
          allLabel="All products"
          ariaLabel="Store coverage"
        />
      </div>
      <DataTable columns={networkColumns(table.sortProps)} rows={table.rows} rowKey={(r) => r.product_id} loading={q.loading} error={q.error} emptyText={q.data?.length ? "No products match these filters." : "No inventory found."} />
      <Pagination page={table.page} pageSize={table.pageSize} total={table.total} noun="products" pageSizes={[10, 25, 50, 100]} onPage={table.setPage} onPageSize={table.setPageSize} />
    </Card>
  );
}
function AgingTab() {
  const q = useApi(() => api.agingStock(AS_OF_DATE));
  const [location, setLocation] = useState("all");
  const rows = q.data ?? EMPTY_AGING;
  const locationOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.location))).sort(), [rows]);
  const filter = useCallback((r: AgingStockRow) => location === "all" || r.location === location, [location]);
  const table = useTableControls(rows, {
    sorters: AGING_SORTERS,
    initialSort: { key: "days", dir: "desc" },
    filter,
    searchText: agingSearch,
    pageSize: 25,
  });
  return (
    <Card
      title="Aging stock"
      count={q.data?.length}
      subtitle="Stock records with no movement (received, transferred or sold) for 30+ days. Oldest first; click Value at cost to see where the most money is tied up."
      actions={<span className="pill pill--neutral">As of {shortDate(AS_OF_DATE)}</span>}
    >
      <div className="toolbar">
        <TableSearch value={table.query} onChange={table.setQuery} placeholder="Search product or location…" />
        <TableSelect value={location} onChange={setLocation} options={locationOptions} allLabel="All locations" ariaLabel="Location" />
      </div>
      <DataTable
        columns={agingColumns(table.sortProps)}
        rows={table.rows}
        rowKey={(r) => `${r.location}-${r.product}`}
        loading={q.loading}
        error={q.error}
        emptyText={rows.length ? "No stock records match these filters." : "Nothing is sitting idle."}
      />
      <Pagination page={table.page} pageSize={table.pageSize} total={table.total} noun="stock records" pageSizes={[10, 25, 50, 100]} onPage={table.setPage} onPageSize={table.setPageSize} />
    </Card>
  );
}
function SellTab() {
  const q = useApi(() => api.sellThrough());
  const [store, setStore] = useState("all");
  const rows = q.data ?? EMPTY_SELL;
  const storeOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.store))).sort(), [rows]);
  const filter = useCallback((r: SellThroughRow) => store === "all" || r.store === store, [store]);
  const table = useTableControls(rows, {
    sorters: SELL_SORTERS,
    initialSort: { key: "pct", dir: "desc" },
    filter,
    searchText: sellSearch,
    pageSize: 25,
  });
  return (
    <Card title="Store sell-through" count={q.data?.length} subtitle="Units sold against units received per store and product. Highest sell-through first.">
      <div className="toolbar">
        <TableSearch value={table.query} onChange={table.setQuery} placeholder="Search product…" />
        <TableSelect value={store} onChange={setStore} options={storeOptions} allLabel="All stores" ariaLabel="Store" />
      </div>
      <DataTable
        columns={sellColumns(table.sortProps)}
        rows={table.rows}
        rowKey={(r) => `${r.store}-${r.product}`}
        loading={q.loading}
        error={q.error}
        emptyText={rows.length ? "No rows match these filters." : "No store sales recorded."}
      />
      <Pagination page={table.page} pageSize={table.pageSize} total={table.total} noun="rows" pageSizes={[10, 25, 50, 100]} onPage={table.setPage} onPageSize={table.setPageSize} />
    </Card>
  );
}
function ScorecardTab() {
  const q = useApi(() => api.supplierScorecard(AS_OF_DATE));
  const [rating, setRating] = useState("all");
  const rows = q.data ?? EMPTY_SCORECARD;
  const filter = useCallback((r: SupplierScorecardRow) => rating === "all" || r.rating === rating, [rating]);
  const table = useTableControls(rows, {
    sorters: SCORECARD_SORTERS,
    initialSort: { key: "rating", dir: "asc" },
    filter,
    searchText: scorecardSearch,
    pageSize: 25,
  });
  return (
    <Card
      title="Supplier scorecard"
      count={q.data?.length}
      subtitle="On-time and fill-rate performance for every supplier with a PO due. Act now first."
      actions={<span className="pill pill--neutral">As of {shortDate(AS_OF_DATE)}</span>}
    >
      <div className="toolbar">
        <TableSearch value={table.query} onChange={table.setQuery} placeholder="Search supplier…" />
        <TableSelect value={rating} onChange={setRating} options={["Act now", "Watch", "Reliable"]} allLabel="All ratings" ariaLabel="Rating" />
      </div>
      <DataTable
        columns={scorecardColumns(table.sortProps)}
        rows={table.rows}
        rowKey={(r) => r.supplier}
        loading={q.loading}
        error={q.error}
        emptyText={rows.length ? "No suppliers match these filters." : "No supplier activity yet."}
      />
      <Pagination page={table.page} pageSize={table.pageSize} total={table.total} noun="suppliers" pageSizes={[10, 25, 50]} onPage={table.setPage} onPageSize={table.setPageSize} />
    </Card>
  );
}

function RiskTab() {
  const q = useApi(() => api.supplyRisk());
  const [level, setLevel] = useState("all");
  const rows = q.data ?? EMPTY_RISK;
  const filter = useCallback((r: SupplyRiskRow) => level === "all" || riskGroup(r.risk_level) === level, [level]);
  const table = useTableControls(rows, {
    sorters: RISK_SORTERS,
    initialSort: { key: "spend", dir: "desc" },
    filter,
    searchText: riskSearch,
    pageSize: 25,
  });
  return (
    <Card title="Supply risk" count={q.data?.length} subtitle="Every purchased product, ranked by received spend, with how exposed it is to a single supplier.">
      <div className="toolbar">
        <TableSearch value={table.query} onChange={table.setQuery} placeholder="Search product, department or supplier…" />
        <TableSelect
          value={level}
          onChange={setLevel}
          options={[
            { value: "High", label: "High: single source" },
            { value: "Medium", label: "Medium: backup over 10% dearer" },
            { value: "Low", label: "Low" },
          ]}
          allLabel="All risk levels"
          ariaLabel="Risk level"
        />
      </div>
      <DataTable
        columns={riskColumns(table.sortProps)}
        rows={table.rows}
        rowKey={(r) => r.product_id}
        loading={q.loading}
        error={q.error}
        emptyText={rows.length ? "No products match these filters." : "No purchased products found."}
      />
      <Pagination page={table.page} pageSize={table.pageSize} total={table.total} noun="products" pageSizes={[10, 25, 50, 100]} onPage={table.setPage} onPageSize={table.setPageSize} />
    </Card>
  );
}

export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get("tab")) ? (params.get("tab") as string) : "network-position";
  return (
    <>
      <PageHeader
        crumbs={["Insights", "Reports"]}
        title="Reports"
        actions={<AllLocationsNote />}
        status={
          <span className="status-line">
            <span className="dot dot--ok" /> Core analytics served live from the OneStock API.
          </span>
        }
      />
      <Tabs tabs={TABS} active={tab} onChange={(id) => setParams({ tab: id })} />
      {tab === "network-position" ? <NetworkTab /> : null}
      {tab === "aging-stock" ? <AgingTab /> : null}
      {tab === "sell-through" ? <SellTab /> : null}
      {tab === "scorecard" ? <ScorecardTab /> : null}
      {tab === "risk" ? <RiskTab /> : null}
    </>
  );
}
