"use client";

import * as React from "react";
import {
  AlertCircle,
  Lock,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  UserCheck,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MinistersTable } from "@/components/ministers/ministers-table";
import { MinisterFormModal } from "@/components/ministers/minister-form-modal";
import { ViewMinisterModal } from "@/components/ministers/view-minister-modal";
import { ToggleMinisterStatusDialog } from "@/components/ministers/toggle-minister-status-dialog";
import {
  ListFooterControls,
  ListScrollViewport,
  useListSlice,
} from "@/components/ui/list-container";
import { CROSS_ZONES, type CrossZone } from "@/types/people";
import {
  ACCOUNT_STATUSES,
  ASSIGNED_MINISTRIES,
  ROLE_LABELS,
  ACCOUNT_ROLES,
  type AccountStatus,
  type AssignedMinistry,
  type UserProfile,
  type UserRole,
} from "@/types/auth";
import type { MinisterSummaryStats } from "@/lib/supabase/ministers";
import { canManageAccount, getCreatableRoles } from "@/lib/auth/permissions";
import { useRealtimeTableSync } from "@/hooks/use-realtime-sync";
import { fetchMinistersAction } from "@/app/(dashboard)/ministers/actions";
import { IDB_CACHE_KEYS, idbGetCache, idbSetCache } from "@/lib/offline/idb";
import { recordCacheAccess, trackClientQuery } from "@/lib/perf/logger";
import { queryKeys } from "@/lib/queries/keys";

interface MinistersWorkspaceProps {
  actorProfile: Pick<
    UserProfile,
    | "id"
    | "role"
    | "assigned_cross_zone"
    | "assigned_ministry"
    | "assigned_level"
  >;
  initialMinisters: UserProfile[];
  initialStats: MinisterSummaryStats;
}

export function MinistersWorkspace({
  actorProfile,
  initialMinisters,
  initialStats,
}: MinistersWorkspaceProps) {
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [zoneFilter, setZoneFilter] = React.useState<CrossZone | "all">("all");
  const [ministryFilter, setMinistryFilter] = React.useState<
    AssignedMinistry | "all"
  >("all");
  const [roleFilter, setRoleFilter] = React.useState<UserRole | "all">("all");
  const [statusFilter, setStatusFilter] = React.useState<AccountStatus | "all">(
    "all"
  );

  // Mobile Filter Bottom Sheet draft states
  const [isFilterSheetOpen, setIsFilterSheetOpen] = React.useState(false);
  const [draftZone, setDraftZone] = React.useState<CrossZone | "all">("all");
  const [draftMinistry, setDraftMinistry] = React.useState<
    AssignedMinistry | "all"
  >("all");
  const [draftRole, setDraftRole] = React.useState<UserRole | "all">("all");
  const [draftStatus, setDraftStatus] = React.useState<AccountStatus | "all">(
    "all"
  );

  const [ministers, setMinisters] =
    React.useState<UserProfile[]>(initialMinisters);
  const [stats, setStats] = React.useState<MinisterSummaryStats>(initialStats);
  const [isLoading, setIsLoading] = React.useState(false);
  const hasSkippedInitialFetch = React.useRef(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingMinister, setEditingMinister] =
    React.useState<UserProfile | null>(null);
  const [viewingMinister, setViewingMinister] =
    React.useState<UserProfile | null>(null);
  const [statusMinister, setStatusMinister] =
    React.useState<UserProfile | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadMinisters = React.useCallback(async () => {
    const cacheKey = `${IDB_CACHE_KEYS.ministers}:${debouncedSearch}:${zoneFilter}:${ministryFilter}:${roleFilter}:${statusFilter}`;
    const cached = await idbGetCache<{
      ministers: UserProfile[];
      stats: MinisterSummaryStats;
    }>(cacheKey);
    if (cached?.data) {
      recordCacheAccess(true, "ministers:list");
      setMinisters(cached.data.ministers);
      setStats(cached.data.stats);
      setIsLoading(false);
    } else {
      recordCacheAccess(false, "ministers:list");
      setIsLoading(true);
    }

    const result = await trackClientQuery(
      "ministers:fetch",
      () =>
        fetchMinistersAction({
          search: debouncedSearch,
          cross_zone: zoneFilter,
          ministry: ministryFilter,
          role: roleFilter,
          status: statusFilter,
        }),
      { supabaseCalls: 2 }
    );

    if (!result.success || !result.data) {
      const msg = result.error ?? "Failed to fetch ministers.";
      setErrorMessage(msg);
      toast.error(msg);
      setIsLoading(false);
      return;
    }

    setErrorMessage(null);
    setMinisters(result.data.ministers);
    setStats(result.data.stats);
    setIsLoading(false);
    void idbSetCache(cacheKey, result.data);
  }, [debouncedSearch, zoneFilter, ministryFilter, roleFilter, statusFilter]);

  React.useEffect(() => {
    if (!hasSkippedInitialFetch.current) {
      hasSkippedInitialFetch.current = true;
      return;
    }

    let cancelled = false;

    async function run() {
      const result = await fetchMinistersAction({
        search: debouncedSearch,
        cross_zone: zoneFilter,
        ministry: ministryFilter,
        role: roleFilter,
        status: statusFilter,
      });

      if (cancelled) return;

      if (!result.success || !result.data) {
        const msg = result.error ?? "Failed to fetch ministers.";
        setErrorMessage(msg);
        toast.error(msg);
        setIsLoading(false);
        return;
      }

      setErrorMessage(null);
      setMinisters(result.data.ministers);
      setStats(result.data.stats);
      setIsLoading(false);
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [debouncedSearch, zoneFilter, ministryFilter, roleFilter, statusFilter]);

  const canCreateAny = getCreatableRoles(actorProfile.role).length > 0;
  const canEditMinister = React.useCallback(
    (target: UserProfile) => canManageAccount(actorProfile, target),
    [actorProfile]
  );

  const activeSheetFilterCount =
    (zoneFilter !== "all" ? 1 : 0) +
    (ministryFilter !== "all" ? 1 : 0) +
    (roleFilter !== "all" ? 1 : 0) +
    (statusFilter !== "all" ? 1 : 0);

  const hasActiveFilters =
    searchInput.trim().length > 0 || activeSheetFilterCount > 0;

  const listSlice = useListSlice(
    ministers,
    `${debouncedSearch}-${zoneFilter}-${ministryFilter}-${roleFilter}-${statusFilter}`
  );

  function handleResetFilters() {
    setSearchInput("");
    setDebouncedSearch("");
    setZoneFilter("all");
    setMinistryFilter("all");
    setRoleFilter("all");
    setStatusFilter("all");
  }

  function openMobileFilterSheet() {
    setDraftZone(zoneFilter);
    setDraftMinistry(ministryFilter);
    setDraftRole(roleFilter);
    setDraftStatus(statusFilter);
    setIsFilterSheetOpen(true);
  }

  function applyMobileFilters() {
    setZoneFilter(draftZone);
    setMinistryFilter(draftMinistry);
    setRoleFilter(draftRole);
    setStatusFilter(draftStatus);
    setIsFilterSheetOpen(false);
  }

  function clearMobileFilters() {
    setDraftZone("all");
    setDraftMinistry("all");
    setDraftRole("all");
    setDraftStatus("all");
    setZoneFilter("all");
    setMinistryFilter("all");
    setRoleFilter("all");
    setStatusFilter("all");
    setIsFilterSheetOpen(false);
  }

  const { recentUpdateLabel } = useRealtimeTableSync({
    channelName: "ministers-workspace-realtime",
    tables: ["profiles", "cross_zones"],
    invalidateQueryKeys: [queryKeys.ministers.all],
    onSync: loadMinisters,
    statusMessage: "Ministers Updated",
  });

  function handleOpenAdd() {
    setEditingMinister(null);
    setIsFormOpen(true);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 pb-20 sm:space-y-6 sm:pb-0">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight sm:text-3xl">
              Ministers &amp; Workers
            </h1>
            {recentUpdateLabel && (
              <Badge
                variant="secondary"
                className="border-emerald-500/30 bg-emerald-500/10 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
              >
                {recentUpdateLabel}
              </Badge>
            )}
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary tabular-nums sm:hidden">
              {ministers.length}
            </span>
          </div>
          <p className="mt-1 hidden text-sm text-muted-foreground sm:block">
            Manage church ministers, leaders, and system accounts with role and
            ministry assignments.
          </p>
        </div>

        {canCreateAny ? (
          <Button
            onClick={handleOpenAdd}
            className="hidden sm:inline-flex"
          >
            <Plus className="h-4 w-4" />
            Add Minister / Account
          </Button>
        ) : (
          <Badge variant="outline" className="gap-1.5 py-1.5 text-xs">
            <Lock className="h-3.5 w-3.5" />
            View only (Member)
          </Badge>
        )}
      </div>

      {/* Summary Cards (Desktop / Tablet only) */}
      <div className="hidden gap-4 sm:grid sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Ministers
            </CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">{stats.total}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active Ministers
            </CardTitle>
            <UserCheck className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              {stats.active}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Inactive Ministers
            </CardTitle>
            <UserMinus className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums">
              {stats.inactive}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Mobile Search + Single Filter Button */}
      <div className="flex items-center gap-2 md:hidden">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search ministers..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9"
            aria-label="Search ministers"
          />
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={openMobileFilterSheet}
          className="shrink-0 gap-1.5"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span>Filter</span>
          {activeSheetFilterCount > 0 && (
            <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary-foreground">
              {activeSheetFilterCount}
            </span>
          )}
        </Button>
      </div>

      {/* Desktop Filters */}
      <div className="hidden flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs md:flex lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search by name, username, mobile, or title..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            value={zoneFilter}
            onValueChange={(val) => setZoneFilter(val as CrossZone | "all")}
          >
            <SelectTrigger className="w-[155px]">
              <SelectValue placeholder="All Zones" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Cross Zones</SelectItem>
              {CROSS_ZONES.map((z) => (
                <SelectItem key={z} value={z}>
                  {z}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={ministryFilter}
            onValueChange={(val) =>
              setMinistryFilter(val as AssignedMinistry | "all")
            }
          >
            <SelectTrigger className="w-[175px]">
              <SelectValue placeholder="All Ministries" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Ministries</SelectItem>
              {ASSIGNED_MINISTRIES.map((ministry) => (
                <SelectItem key={ministry} value={ministry}>
                  {ministry}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={roleFilter}
            onValueChange={(val) => setRoleFilter(val as UserRole | "all")}
          >
            <SelectTrigger className="w-[145px]">
              <SelectValue placeholder="All Roles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Roles</SelectItem>
              {ACCOUNT_ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={statusFilter}
            onValueChange={(val) =>
              setStatusFilter(val as AccountStatus | "all")
            }
          >
            <SelectTrigger className="w-[130px]">
              <SelectValue placeholder="All Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              {ACCOUNT_STATUSES.map((st) => (
                <SelectItem key={st} value={st}>
                  {st}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            <p className="font-medium">Unable to load Ministers data</p>
            <p className="text-xs opacity-90">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Table / Compact Cards */}
      <ListScrollViewport
        mode={listSlice.mode}
        hasMore={listSlice.hasMore}
        onLoadMore={listSlice.loadMore}
      >
        <MinistersTable
          ministers={listSlice.visibleItems}
          isLoading={isLoading}
          canEditMinister={canEditMinister}
          onView={(m) => setViewingMinister(m)}
          onEdit={(m) => {
            setEditingMinister(m);
            setIsFormOpen(true);
          }}
          onToggleStatus={(m) => setStatusMinister(m)}
        />
      </ListScrollViewport>

      {!isLoading && (
        <ListFooterControls
          mode={listSlice.mode}
          pageSize={listSlice.pageSize}
          currentPage={listSlice.currentPage}
          totalPages={listSlice.totalPages}
          totalItems={listSlice.totalItems}
          visibleCount={listSlice.visibleItems.length}
          hasMore={listSlice.hasMore}
          onPageChange={listSlice.setPage}
          onPageSizeChange={listSlice.setPageSize}
          onLoadMore={listSlice.loadMore}
        />
      )}

      {/* Mobile Filter Bottom Sheet */}
      {isFilterSheetOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setIsFilterSheetOpen(false)}
          />
          <div className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold">Filters</h3>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setIsFilterSheetOpen(false)}
                aria-label="Close filters"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="m-filter-zone">Cross Zone</Label>
                <Select
                  value={draftZone}
                  onValueChange={(val) =>
                    setDraftZone(val as CrossZone | "all")
                  }
                >
                  <SelectTrigger id="m-filter-zone">
                    <SelectValue placeholder="All Cross Zones" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Cross Zones</SelectItem>
                    {CROSS_ZONES.map((z) => (
                      <SelectItem key={z} value={z}>
                        {z}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="m-filter-ministry">Assigned Ministry</Label>
                <Select
                  value={draftMinistry}
                  onValueChange={(val) =>
                    setDraftMinistry(val as AssignedMinistry | "all")
                  }
                >
                  <SelectTrigger id="m-filter-ministry">
                    <SelectValue placeholder="All Ministries" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Ministries</SelectItem>
                    {ASSIGNED_MINISTRIES.map((ministry) => (
                      <SelectItem key={ministry} value={ministry}>
                        {ministry}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <Label htmlFor="m-filter-role">Role</Label>
                  <Select
                    value={draftRole}
                    onValueChange={(val) =>
                      setDraftRole(val as UserRole | "all")
                    }
                  >
                    <SelectTrigger id="m-filter-role">
                      <SelectValue placeholder="All Roles" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Roles</SelectItem>
                      {ACCOUNT_ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="m-filter-status">Status</Label>
                  <Select
                    value={draftStatus}
                    onValueChange={(val) =>
                      setDraftStatus(val as AccountStatus | "all")
                    }
                  >
                    <SelectTrigger id="m-filter-status">
                      <SelectValue placeholder="All Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      {ACCOUNT_STATUSES.map((st) => (
                        <SelectItem key={st} value={st}>
                          {st}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={clearMobileFilters}
                >
                  Clear Filters
                </Button>
                <Button type="button" onClick={applyMobileFilters}>
                  Apply Filters
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Floating Action Button (Add Minister) */}
      {canCreateAny && (
        <Button
          type="button"
          onClick={handleOpenAdd}
          size="icon"
          aria-label="Add Minister"
          title="Add Minister"
          className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-5 z-40 h-14 w-14 rounded-full shadow-lg sm:hidden"
        >
          <Plus className="h-6 w-6" />
        </Button>
      )}

      {/* Modals */}
      <MinisterFormModal
        key={`${editingMinister?.id ?? "new"}-${isFormOpen}`}
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) setEditingMinister(null);
        }}
        actorRole={actorProfile.role}
        actorCrossZone={actorProfile.assigned_cross_zone}
        actorLevel={actorProfile.assigned_level}
        actorMinistry={actorProfile.assigned_ministry}
        minister={editingMinister}
        onSuccess={loadMinisters}
      />

      <ViewMinisterModal
        key={viewingMinister?.id ?? "none"}
        minister={viewingMinister}
        open={Boolean(viewingMinister)}
        canEdit={viewingMinister ? canEditMinister(viewingMinister) : false}
        onOpenChange={(open) => {
          if (!open) setViewingMinister(null);
        }}
        onEdit={(m) => {
          setEditingMinister(m);
          setIsFormOpen(true);
        }}
        onToggleStatus={(m) => setStatusMinister(m)}
      />

      <ToggleMinisterStatusDialog
        minister={statusMinister}
        open={Boolean(statusMinister)}
        onOpenChange={(open) => {
          if (!open) setStatusMinister(null);
        }}
        onSuccess={loadMinisters}
      />
    </div>
  );
}
