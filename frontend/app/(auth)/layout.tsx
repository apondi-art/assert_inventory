export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-sidebar text-sidebar-foreground lg:block">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(60rem_40rem_at_-10%_-10%,#0e86c4_0%,transparent_55%),radial-gradient(40rem_30rem_at_110%_110%,#f2ba21_0%,transparent_45%)] opacity-30" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <div className="flex items-center gap-3">
            <img src="/crest.png" alt="" width={52} height={52} className="size-13 rounded-full bg-white/95 p-1" />
            <div className="leading-tight">
              <p className="text-base font-semibold">County Government of Kisumu</p>
              <p className="text-sm text-sidebar-muted">Harbour of Prosperity</p>
            </div>
          </div>
          <div>
            <h2 className="max-w-md text-balance text-4xl font-semibold leading-tight tracking-tight">Every asset, accounted for.</h2>
            <p className="mt-4 max-w-md text-pretty text-sidebar-muted">
              One register for land, buildings, vehicles, equipment, stores and projects — with approvals, custody and a full audit trail.
            </p>
          </div>
          <p className="text-xs text-sidebar-muted">Integrated Asset Register &amp; Management System</p>
        </div>
      </aside>
      <main className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img src="/crest.png" alt="" width={44} height={44} className="size-11 rounded-full" />
            <p className="text-sm font-semibold leading-tight">County Government of Kisumu<br /><span className="font-normal text-muted-foreground">Asset Register</span></p>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
