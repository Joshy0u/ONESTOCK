import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { PageHeader } from "../components/PageHeader";
import { Card } from "../components/Card";
import { Tabs } from "../components/Tabs";
import { DataTable, type Column } from "../components/DataTable";
import { Pagination } from "../components/Pagination";
import { TableSearch, TableSelect } from "../components/TableControls";
import { useTableControls, type SortValue } from "../hooks/useTableControls";
import { money, num, pct, qty, shortDate } from "../lib/format";
import type { AgingStockRow, NetworkPositionRow, SellThroughRow } from "../types";

type SortPropsFn = (key: string) => { onSort: () => void; sorted: "asc" | "desc" | undefined };
// Stable empty list so the table does not re-sort on every render while data loads.
const EMPTY_NETWORK: NetworkPositionRow[] = [];

const TABS = [
  { id: "network-position", label: "Network position" },
  { id: "aging-stock", label: "Aging stock" },
  { id: "sell-through", label: "Store sell-through" },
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

const agingColumns: Column<AgingStockRow>[] = [
  { key: "location", header: "Location", render: (r) => r.location },
  {
    key: "product",
    header: "Product",
    render: (r) => (
      <div className="cell-stack">
        <span className="cell-title">{r.product}</span>
        <span className="cell-sub">{r.unit}</span>
      </div>
    ),
  },
  { key: "qty", header: "On hand", align: "right", render: (r) => qty(r.quantity_on_hand) },
  { key: "received", header: "Last received", render: (r) => shortDate(r.last_received) },
  { key: "sent", header: "Last sent or sold", render: (r) => shortDate(r.last_sent_or_sold) },
  { key: "days", header: "Days idle", align: "right", render: (r) => <span className={r.days_without_movement >= 45 ? "text-danger" : ""}>{num(r.days_without_movement)}</span> },
  { key: "value", header: "Value at cost", align: "right", render: (r) => money(r.value_at_cost) },
  { key: "share", header: "Share of network", align: "right", render: (r) => pct(r.pct_of_network_value) },
];

const sellColumns: Column<SellThroughRow>[] = [
  { key: "store", header: "Store", render: (r) => r.store },
  {
    key: "product",
    header: "Product",
    render: (r) => (
      <div className="cell-stack">
        <span className="cell-title">{r.product}</span>
        <span className="cell-sub">{r.unit}</span>
      </div>
    ),
  },
  { key: "in", header: "Units in", align: "right", render: (r) => qty(r.units_in) },
  { key: "sold", header: "Units sold", align: "right", render: (r) => qty(r.units_sold) },
  { key: "pct", header: "Sell-through", align: "right", render: (r) => pct(r.sell_through_pct) },
  { key: "onhand", header: "On hand", align: "right", render: (r) => qty(r.quantity_on_hand) },
  { key: "revenue", header: "Revenue", align: "right", render: (r) => money(r.revenue) },
];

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
  const q = useApi(() => api.agingStock());
  return (
    <Card title="Aging stock" count={q.data?.length} subtitle="Stock records with no movement for 30+ days, by value tied up.">
      <DataTable columns={agingColumns} rows={q.data ?? []} rowKey={(r) => `${r.location}-${r.product}`} loading={q.loading} error={q.error} emptyText="Nothing is sitting idle." />
    </Card>
  );
}
function SellTab() {
  const q = useApi(() => api.sellThrough());
  return (
    <Card title="Store sell-through" count={q.data?.length} subtitle="Units sold against units received per store and product.">
      <DataTable columns={sellColumns} rows={q.data ?? []} rowKey={(r) => `${r.store}-${r.product}`} loading={q.loading} error={q.error} emptyText="No store sales recorded." />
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
    </>
  );
}
