"use client";

import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError, api, setStepUpHandler, setUnauthorizedHandler } from "@/lib/api";
import type { Me } from "@/lib/types";
import { StepUpDialog } from "@/components/patterns/step-up-dialog";

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        refetchOnWindowFocus: false,
        retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
      },
    },
  });
}

interface AuthCtx {
  me: Me | null;
  loading: boolean;
  can: (perm: string) => boolean;
  canAny: (...perms: string[]) => boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}
const AuthContext = createContext<AuthCtx | null>(null);
export const useAuth = () => {
  const c = useContext(AuthContext);
  if (!c) throw new Error("useAuth outside provider");
  return c;
};

const PUBLIC_PATHS = ["/login", "/forgot-password", "/reset-password", "/accept-invitation"];

function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["me"],
    queryFn: () => api.get<Me>("/auth/me"),
    retry: false,
    staleTime: 60_000,
  });
  const me = q.data ?? null;
  const perms = useMemo(() => new Set(me?.permissions ?? []), [me]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      qc.setQueryData(["me"], null);
      if (!PUBLIC_PATHS.some((p) => window.location.pathname.startsWith(p))) router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    });
    return () => setUnauthorizedHandler(null);
  }, [qc, router]);

  // route guards: unauthenticated → /login; pending MFA / password → their screens
  useEffect(() => {
    if (q.isLoading) return;
    const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
    if (!me) {
      if (!isPublic) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (me.pending === "mfa" && pathname !== "/login") router.replace("/login?step=mfa");
    else if (me.pending === "mfa_enrol" && pathname !== "/mfa-setup") router.replace("/mfa-setup");
    else if (me.pending === "password" && pathname !== "/change-password") router.replace("/change-password");
    else if (!me.pending && isPublic && !pathname.startsWith("/reset-password") && !pathname.startsWith("/accept-invitation")) router.replace("/");
  }, [me, q.isLoading, pathname, router]);

  const value = useMemo<AuthCtx>(
    () => ({
      me,
      loading: q.isLoading,
      can: (p) => perms.has(p),
      canAny: (...ps) => ps.some((p) => perms.has(p)),
      refresh: async () => {
        await qc.invalidateQueries({ queryKey: ["me"] });
      },
      signOut: async () => {
        try {
          await api.post("/auth/logout");
        } finally {
          qc.clear();
          router.replace("/login");
        }
      },
    }),
    [me, q.isLoading, perms, qc, router],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Sensitive actions ask for the MFA code (or password) once; the failed request is then retried automatically. */
function StepUpHost({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pending = useRef<{ resolve: () => void; reject: (e: unknown) => void } | null>(null);
  const handler = useCallback(
    () =>
      new Promise<void>((resolve, reject) => {
        pending.current = { resolve, reject };
        setOpen(true);
      }),
    [],
  );
  useEffect(() => {
    setStepUpHandler(handler);
    return () => setStepUpHandler(null);
  }, [handler]);
  return (
    <>
      {children}
      <StepUpDialog
        open={open}
        onDone={() => {
          setOpen(false);
          pending.current?.resolve();
        }}
        onCancel={() => {
          setOpen(false);
          pending.current?.reject(new ApiError(401, "STEP_UP_CANCELLED", "Confirmation cancelled"));
        }}
      />
    </>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(makeClient);
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={client}>
        <TooltipProvider delay={200}>
          <AuthProvider>
            <StepUpHost>{children}</StepUpHost>
          </AuthProvider>
          <Toaster position="bottom-right" richColors closeButton />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
