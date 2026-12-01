import { Skeleton } from "@/components/ui/skeleton";

export function DashboardContentSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Page Title */}
      <div className="space-y-2">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="hidden h-4 w-80 sm:block" />
      </div>

      {/* Search & Filter Row */}
      <div className="flex items-center gap-2.5">
        <Skeleton className="h-9 flex-1 rounded-lg" />
        <Skeleton className="h-9 w-24 rounded-lg" />
        <Skeleton className="hidden h-9 w-32 rounded-lg md:block" />
      </div>

      {/* Mobile Card Skeletons */}
      <div className="grid gap-2.5 md:hidden">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5"
          >
            <div className="space-y-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3.5 w-28" />
            </div>
            <Skeleton className="h-8 w-16 rounded-lg" />
          </div>
        ))}
      </div>

      {/* Desktop Table Skeleton */}
      <div className="hidden space-y-3 rounded-xl border border-border bg-card p-5 md:block">
        {Array.from({ length: 7 }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-4 py-1.5">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="ml-auto h-8 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardShellSkeleton() {
  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar Skeleton */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-card p-4 lg:flex lg:flex-col lg:justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-3 border-b border-border pb-4">
            <Skeleton className="h-10 w-10 rounded-lg" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} className="h-10 w-full rounded-lg" />
            ))}
          </div>
        </div>
        <div className="space-y-3 border-t border-border pt-4">
          <Skeleton className="h-14 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar Skeleton */}
        <header className="flex h-14 items-center justify-between border-b border-border bg-card px-4 lg:hidden">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-8 w-8 rounded-md" />
            <Skeleton className="h-5 w-24" />
          </div>
          <Skeleton className="h-8 w-8 rounded-md" />
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <DashboardContentSkeleton />
        </main>
      </div>
    </div>
  );
}
