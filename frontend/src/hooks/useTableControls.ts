import { useEffect, useMemo, useState } from "react";

export type SortDir = "asc" | "desc";
export type SortValue = number | string | null | undefined;

/**
 * C-1: search, filtering, sorting and paging for any table, so every screen behaves the same way.
 *
 * - `sorters` maps a column key to the value that column is sorted by.
 *   Keep it stable (define it outside the component) so the table does not re-sort on every render.
 * - `filter` keeps only the rows that pass the screen's own filters (wrap it in useCallback).
 * - `searchText` returns the text a row can be found by (name, SKU, supplier...). Search ignores upper/lower case.
 * - `pageSize` turns paging on. Without it, every row is shown.
 * - Empty values (null / undefined) always go to the bottom, in both directions.
 * - Clicking a new column sorts it ascending first; clicking it again flips the direction.
 * - Any change to the rows, search or filter goes back to page 1.
 */
export function useTableControls<T>(
  rows: T[],
  options: {
    sorters: Record<string, (row: T) => SortValue>;
    initialSort: { key: string; dir: SortDir };
    filter?: (row: T) => boolean;
    searchText?: (row: T) => string;
    pageSize?: number;
  },
) {
  const { sorters, filter, initialSort, searchText } = options;
  const [sortKey, setSortKey] = useState(initialSort.key);
  const [sortDir, setSortDir] = useState<SortDir>(initialSort.dir);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(options.pageSize ?? 0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = rows.filter(
      (r) => (!filter || filter(r)) && (!q || !searchText || searchText(r).toLowerCase().includes(q)),
    );
    const valueOf = sorters[sortKey];
    if (valueOf) {
      const dir = sortDir === "asc" ? 1 : -1;
      out.sort((a, b) => {
        const x = valueOf(a);
        const y = valueOf(b);
        const xEmpty = x == null;
        const yEmpty = y == null;
        if (xEmpty || yEmpty) return xEmpty === yEmpty ? 0 : xEmpty ? 1 : -1;
        if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
        return String(x).localeCompare(String(y)) * dir;
      });
    }
    return out;
  }, [rows, filter, searchText, query, sorters, sortKey, sortDir]);

  useEffect(() => setPage(1), [rows, filter, query, pageSize]);

  const paged = pageSize > 0 ? filtered.slice((page - 1) * pageSize, page * pageSize) : filtered;

  const sortBy = (key: string) => {
    if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  /** Spread into a DataTable column: `{ key: "x", ...sortProps("x"), ... }` */
  const sortProps = (key: string) => ({
    onSort: () => sortBy(key),
    sorted: sortKey === key ? sortDir : undefined,
  });

  return {
    /** Rows to show on the current page (all rows when paging is off). */
    rows: paged,
    /** Number of rows after search and filters, before paging. */
    total: filtered.length,
    sortKey,
    sortDir,
    sortProps,
    query,
    setQuery,
    page,
    setPage,
    pageSize,
    setPageSize,
  };
}
