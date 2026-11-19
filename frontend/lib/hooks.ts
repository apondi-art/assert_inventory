"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { OrgUnit } from "@/lib/types";

export function useOrg(kind?: string) {
  return useQuery({
    queryKey: ["org", kind ?? "all"],
    queryFn: () => api.get<OrgUnit[]>("/core/org", { kind }),
    staleTime: 60_000,
  });
}

/** Departments and municipalities: the units that own assets. */
export function useOwners() {
  const d = useOrg("department");
  const m = useOrg("municipality");
  return { data: [...(d.data ?? []), ...(m.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)), isLoading: d.isLoading || m.isLoading };
}

export function useCodes(set: string) {
  return useQuery({ queryKey: ["codes", set], queryFn: () => api.get<any[]>(`/core/codes/${set}`), staleTime: 60_000 });
}
