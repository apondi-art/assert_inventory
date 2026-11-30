import { describe, expect, it } from "vitest";
import { cleanQuery } from "./list-query";
import type { DatasetColumn, DatasetDef, QueryState } from "./types";

const column = (key: string, extra: Partial<DatasetColumn> = {}): DatasetColumn =>
  ({ key, label: key, type: "text", filterable: true, sortable: true, groupable: true, ops: [], masked: false, filterKind: "text", ...extra });
const def: DatasetDef = {
  key: "d", label: "D", module: "m", dateFields: [], searchable: false, supportsAsAt: false, mainFilters: [],
  defaultColumns: ["name", "state"], defaultSort: [{ field: "name", dir: "asc" }],
  columns: [column("name"), column("state"), column("blob", { filterable: false, sortable: false })],
};
const base: QueryState = { dataset: "d", filters: [], page: 1, page_size: 25 };

describe("cleanQuery", () => {
  it("keeps what the report offers", () => {
    const q = { ...base, columns: ["state"], sort: [{ field: "state", dir: "desc" as const }], filters: [{ field: "name", op: "contains", value: "a" }] };
    expect(cleanQuery(q, def)).toMatchObject({ columns: ["state"], sort: q.sort, filters: q.filters });
  });

  it("drops columns, sorting and filters that are gone or not permitted", () => {
    const q = { ...base, columns: ["secret", "name"], sort: [{ field: "blob", dir: "asc" as const }], filters: [{ field: "secret", op: "eq", value: 1 }, { field: "blob", op: "empty" }], as_at: "2026-01-01" };
    expect(cleanQuery(q, def)).toMatchObject({ columns: ["name"], sort: def.defaultSort, filters: [], as_at: undefined });
  });

  it("falls back to the default columns when none of the chosen ones is left", () => {
    expect(cleanQuery({ ...base, columns: ["secret"] }, def).columns).toEqual(["name", "state"]);
  });
});
