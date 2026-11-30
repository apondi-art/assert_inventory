import type { DatasetDef, QueryState } from "@/lib/types";

/**
 * A query from a shared link or a saved view, cut down to what this report offers this person.
 * Columns can be removed, or hidden by permission, after the link was made; asking for them
 * would fail the whole list, so they are left out.
 */
export function cleanQuery(query: QueryState, def: DatasetDef): QueryState {
  const columns = new Map(def.columns.map((c) => [c.key, c]));
  const shown = query.columns?.filter((k) => columns.has(k));
  const sort = query.sort?.filter((s) => columns.get(s.field)?.sortable);
  return {
    ...query,
    columns: shown?.length ? shown : def.defaultColumns.filter((k) => columns.has(k)),
    sort: sort?.length ? sort : def.defaultSort,
    filters: query.filters.filter((f) => columns.get(f.field)?.filterable),
    as_at: def.supportsAsAt ? query.as_at : undefined,
  };
}
