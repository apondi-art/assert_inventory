"use client";

import { PermissionDraftProvider, SaveBar } from "@/components/permissions/draft-context";

export default function PermissionsLayout({ children }: { children: React.ReactNode }) {
  return (
    <PermissionDraftProvider>
      <div className="pb-20">{children}</div>
      <SaveBar />
    </PermissionDraftProvider>
  );
}
