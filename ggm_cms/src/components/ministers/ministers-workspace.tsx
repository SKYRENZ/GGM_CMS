"use client";

import * as React from "react";
import {
  AlertCircle,
  Lock,
  Plus,
  RotateCcw,
  Search,
  UserCheck,
  UserMinus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { CROSS_ZONES, LEVELS, type CrossZone, type Level } from "@/types/people";
import {
  ROLE_LABELS,
  USER_ROLES,
  type UserProfile,
  type UserRole,
} from "@/types/auth";
import type { MinisterSummaryStats } from "@/lib/supabase/ministers";
import { canManageAccount, getCreatableRoles } from "@/lib/auth/permissions";
import { fetchMinistersAction } from "@/app/(dashboard)/ministers/actions";

interface MinistersWorkspaceProps {
  actorProfile: Pick<
    UserProfile,
    "id" | "role" | "assigned_cross_zone" | "assigned_level"
  >;
}

export function MinistersWorkspace({ actorProfile }: MinistersWorkspaceProps) {
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [zoneFilter, setZoneFilter] = React.useState<CrossZone | "all">("all");
  const [levelFilter, setLevelFilter] = React.useState<Level | "all">("all");
  const [roleFilter, setRoleFilter] = React.useState<UserRole | "all">("all");

  const [ministers, setMinisters] = React.useState<UserProfile[]>([]);
  const [stats, setStats] = React.useState<MinisterSummaryStats>({
    total: 0,
    active: 0,
    inactive: 0,
  });
  const [isLoading, setIsLoading] = React.useState(true);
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
    setIsLoading(true);
    const result = await fetchMinistersAction({
      search: debouncedSearch,
      cross_zone: zoneFilter,
      level: levelFilter,
      role: roleFilter,
    });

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
  }, [debouncedSearch, zoneFilter, levelFilter, roleFilter]);

  React.useEffect(() => {
    let cancelled = false;

    async function run() {
      const result = await fetchMinistersAction({
        search: debouncedSearch,
        cross_zone: zoneFilter,
        level: levelFilter,
        role: roleFilter,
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
  }, [debouncedSearch, zoneFilter, levelFilter, roleFilter]);

  const canCreateAny = getCreatableRoles(actorProfile.role).length > 0;
  const canEditMinister = React.useCallback(
    (target: UserProfile) => canManageAccount(actorProfile, target),
    [actorProfile]
  );

  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    zoneFilter !== "all" ||
    levelFilter !== "all" ||
    roleFilter !== "all";

  const listSlice = useListSlice(
    ministers,
    `${debouncedSearch}-${zoneFilter}-${levelFilter}-${roleFilter}`
  );

  function handleResetFilters() {
    setSearchInput("");
    setDebouncedSearch("");
    setZoneFilter("all");
    setLevelFilter("all");
    setRoleFilter("all");
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Ministers &amp; Workers
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage church ministers, leaders, and system accounts with role and
            ministry assignments.
          </p>
        </div>

        {canCreateAny ? (
          <Button
            onClick={() => {
              setEditingMinister(null);
              setIsFormOpen(true);
            }}
            className="w-full sm:w-auto"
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

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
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

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs lg:flex-row lg:items-center">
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

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:flex lg:items-center">
          <Select
            value={zoneFilter}
            onValueChange={(val) => setZoneFilter(val as CrossZone | "all")}
          >
            <SelectTrigger className="w-full lg:w-[160px]">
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
            value={levelFilter}
            onValueChange={(val) => setLevelFilter(val as Level | "all")}
          >
            <SelectTrigger className="w-full lg:w-[150px]">
              <SelectValue placeholder="All Levels" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Levels</SelectItem>
              {LEVELS.map((lvl) => (
                <SelectItem key={lvl} value={lvl}>
                  {lvl}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={roleFilter}
            onValueChange={(val) => setRoleFilter(val as UserRole | "all")}
          >
            <SelectTrigger className="w-full lg:w-[150px]">
              <SelectValue placeholder="All Roles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Roles</SelectItem>
              {USER_ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_LABELS[r]}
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

      {/* Table */}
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
        minister={editingMinister}
        onSuccess={loadMinisters}
      />

      <ViewMinisterModal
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
