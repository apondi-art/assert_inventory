"use client";

import { use, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ScanLine } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage } from "@/lib/api";

/** Where a scanned QR code lands: finds the asset behind the tag and opens it. (Signing in first is handled by the app shell.) */
export default function ScanPage({ params }: { params: Promise<{ tagCode: string }> }) {
  const { tagCode } = use(params);
  const router = useRouter();
  const q = useQuery({ queryKey: ["scan", tagCode], queryFn: () => api.get<{ id: string } | null>(`/tagging/tags/scan/${encodeURIComponent(tagCode)}`), retry: false });

  useEffect(() => { if (q.data?.id) router.replace(`/registers/assets/${q.data.id}`); }, [q.data, router]);

  if (q.isLoading || q.data) return (
    <div className="mx-auto mt-16 max-w-sm text-center">
      <ScanLine className="mx-auto mb-3 size-8 text-muted-foreground" />
      <p className="mb-4 text-sm text-muted-foreground">Opening asset…</p>
      <Skeleton className="h-10 rounded-lg" />
    </div>
  );
  return (
    <div className="mx-auto mt-16 max-w-sm text-center">
      <ScanLine className="mx-auto mb-3 size-8 text-muted-foreground" />
      <h1 className="text-lg font-semibold">No asset found for this tag</h1>
      <p className="mt-2 text-sm text-muted-foreground">{q.error ? errorMessage(q.error) : `The tag ${tagCode} is not active. It may have been replaced or voided.`}</p>
      <Link href="/registers/assets" className="mt-4 inline-block text-sm text-primary hover:underline">Go to the asset register</Link>
    </div>
  );
}
