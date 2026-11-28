import { useMemo, useState } from "react";

export type SortDir = "asc" | "desc";
export type SortValue = number | string | null | undefined;

/**
 * Sorting and filtering for any table, so every screen behaves the same way.
 * (C-1 will add search and paging here and move the other tables onto it.)
 *
 * - `sorters` maps a column key to the value that column is sorted by.
 *   Keep it stable (define it outside the component) so the table does not re-sort on every render.
 * - Empty values (null / undefined) always go to the bottom, in both directions.
 * - Clicking a new column sorts it ascending first; clicking it again flips the direction.
 */
export function useTableControls<T>(
  rows: T[],
  options: {
    sorters: Record<string, (row: T) => SortValue>;
    initialSort: { key: string; dir: SortDir };
    filter?: (row: T) => boolean;
  },
) {
  const { sorters, filter, initialSort } = options;
  const [sortKey, setSortKey] = useState(initialSort.key);
  const [sortDir, setSortDir] = useState<SortDir>(initialSort.dir);

  const result = useMemo(() => {
    const out = filter ? rows.filter(filter) : [...rows];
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
  }, [rows, filter, sorters, sortKey, sortDir]);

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

  return { rows: result, sortKey, sortDir, sortProps };
}
