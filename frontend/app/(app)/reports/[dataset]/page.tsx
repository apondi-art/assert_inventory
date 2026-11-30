"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DataList } from "@/components/patterns/data-list";
import { PageHeader } from "@/components/patterns/page-header";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { DatasetDef, QueryFilter } from "@/lib/types";

function Inner() {
  const { dataset } = useParams<{ dataset: string }>();
  const sp = useSearchParams();
  const def = useQuery({ queryKey: ["dataset", dataset], queryFn: () => api.get<DatasetDef>(`/reporting/datasets/${dataset}`) });
  const initial: QueryFilter[] = [];
  for (const [k, v] of sp.entries()) if (k.startsWith("f.")) initial.push({ field: k.slice(2), op: "eq", value: v });
  // the list rewrites its own `s` parameter, so only a different report or drill-down link starts it afresh
  const preset = JSON.stringify(initial);
  return (
    <>
      <PageHeader title={def.data?.label ?? "Report"} description={def.data?.description} />
      <DataList key={dataset + preset} dataset={dataset} initialFilters={initial} />
    </>
  );
}
export default function DatasetPage() {
  return <Suspense><Inner /></Suspense>;
}
