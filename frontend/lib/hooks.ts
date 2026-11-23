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

import { useEffect } from "react";
import { loadAbbreviations } from "@/lib/abbreviations";
import { useAuth } from "@/components/providers/providers";
import { ROLES } from "@/lib/roles";

/**
 * Fetches abbreviations from the DB and merges them into the live registry.
 * Only runs once the user is authenticated — avoids a 401 on the login page.
 */
export function useAbbreviationsSync() {
  const { me } = useAuth();
  const q = useQuery({
    queryKey: ["abbreviations"],
    queryFn: () => api.get<{ code: string; meaning: string }[]>("/core/abbreviations"),
    staleTime: 5 * 60_000,
    enabled: !!me,
  });
  useEffect(() => {
    if (q.data) loadAbbreviations(q.data);
  }, [q.data]);
}

export interface RoleLabel { code: string; name: string; shortName: string; defaultScope: string }

/** Role names as the Head of AMU has worded them (never the raw codes). */
export function useRoleLabels() {
  const q = useQuery({ queryKey: ["role-names"], queryFn: () => api.get<RoleLabel[]>("/iam/role-names"), staleTime: 60_000 });
  const by = new Map((q.data ?? []).map((r) => [r.code, r]));
  const fallback = (c: string) => ROLES[c as keyof typeof ROLES];
  return {
    roles: q.data ?? [],
    name: (c: string) => by.get(c)?.name ?? fallback(c)?.name ?? c,
    short: (c: string) => by.get(c)?.shortName ?? fallback(c)?.short ?? c,
    scopeOf: (c: string) => by.get(c)?.defaultScope ?? fallback(c)?.scope ?? "county",
    options: (q.data ?? []).map((r) => ({ value: r.code, label: r.name })),
  };
}

/** Active assets as picker options ("asset no. — description"), so forms never ask for a raw ID. */
export function useAssetOptions() {
  const q = useQuery({
    queryKey: ["asset-options"],
    queryFn: () => api.get<{ data: { id: string; asset_no: string | null; description: string }[] }>("/assets/assets", { lifecycleStatus: "active", pageSize: 200 }),
    staleTime: 30_000,
  });
  return { options: (q.data?.data ?? []).map((a) => ({ value: a.id, label: `${a.asset_no ?? "Draft"} — ${a.description}` })), isLoading: q.isLoading };
}

/** People as picker options ("name — job title"). */
export function useUserOptions() {
  const q = useQuery({
    queryKey: ["user-options"],
    queryFn: () => api.get<{ data: { id: string; full_name: string; job_title?: string | null }[] }>("/users", { status: "active", pageSize: 200 }),
    staleTime: 60_000,
  });
  return { options: (q.data?.data ?? []).map((u) => ({ value: u.id, label: `${u.full_name}${u.job_title ? ` — ${u.job_title}` : ""}` })), isLoading: q.isLoading };
}
