"use client";

import * as React from "react";
import {
  AlertTriangle,
  Check,
  History,
  Loader2,
  Power,
  QrCode,
  Search,
  Shield,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { QrIdCard } from "@/components/attendance/qr-id-card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ListFooterControls,
  ListScrollViewport,
  useListSlice,
} from "@/components/ui/list-container";
import { CROSS_ZONES, type CrossZone, type Level } from "@/types/people";
import {
  ACCOUNT_ROLES,
  ASSIGNED_MINISTRIES,
  ROLE_LABELS,
  type AccountStatus,
  type ApprovalStatus,
  type AssignedMinistry,
  type AuditLog,
  type UserProfile,
  type UserRole,
} from "@/types/auth";
import {
  bulkDeactivateMemberAccountsAction,
  deleteUserAccountAction,
  fetchAuditLogsAction,
  fetchUsersAction,
  updateUserAccessAction,
} from "@/app/(dashboard)/users/actions";

interface UsersManagementProps {
  currentAdminId: string;
}

const APPROVAL_BADGE: Record<
  ApprovalStatus,
  { label: string; variant: "warning" | "success" | "destructive" }
> = {
  pending: { label: "Pending", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Declined", variant: "destructive" },
};

export function UsersManagement({ currentAdminId }: UsersManagementProps) {
  const [users, setUsers] = React.useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = React.useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [declineTarget, setDeclineTarget] =
    React.useState<UserProfile | null>(null);
  const [deleteTarget, setDeleteTarget] =
    React.useState<UserProfile | null>(null);
  const [qrTarget, setQrTarget] = React.useState<UserProfile | null>(null);
  const [tab, setTab] = React.useState<
    "pending" | "all" | "member-audit" | "audit"
  >("pending");
  const [search, setSearch] = React.useState("");
  const [isBulkDeactivating, setIsBulkDeactivating] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;

    async function load() {
      const [usersRes, logsRes] = await Promise.all([
        fetchUsersAction(),
        fetchAuditLogsAction(),
      ]);
      if (cancelled) return;
      if (!usersRes.success || !usersRes.data) {
        toast.error(usersRes.error ?? "Failed to load users.");
      } else {
        setUsers(usersRes.data);
      }
      if (logsRes.success && logsRes.data) {
        setAuditLogs(logsRes.data);
      }
      setIsLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleUpdate(
    userId: string,
    patch: {
      approval_status?: ApprovalStatus;
      status?: AccountStatus;
      role?: UserRole;
      assigned_cross_zone?: CrossZone;
      assigned_ministry?: AssignedMinistry | null;
      assigned_level?: Level | null;
    },
    successMessage: string
  ) {
    setBusyId(userId);
    try {
      const result = await updateUserAccessAction({ userId, ...patch });
      if (!result.success || !result.data) {
        toast.error(result.error ?? "Update failed.");
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? result.data! : u))
      );
      toast.success(successMessage);
      const logsRes = await fetchAuditLogsAction();
      if (logsRes.success && logsRes.data) {
        setAuditLogs(logsRes.data);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteAccount(target: UserProfile) {
    setBusyId(target.id);
    try {
      const res = await deleteUserAccountAction(target.id);
      if (!res.success) {
        toast.error(res.error ?? "Failed to delete account.");
        return;
      }
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      toast.success(`Account @${target.username} deleted.`);
      setDeleteTarget(null);
      const logsRes = await fetchAuditLogsAction();
      if (logsRes.success && logsRes.data) {
        setAuditLogs(logsRes.data);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkDeactivateMembers() {
    setIsBulkDeactivating(true);
    try {
      const res = await bulkDeactivateMemberAccountsAction();
      if (!res.success) {
        toast.error(res.error ?? "Failed to deactivate member accounts.");
        return;
      }
      const count = res.data?.count ?? 0;
      setUsers((prev) =>
        prev.map((u) =>
          u.role === "member" && u.status === "Active"
            ? { ...u, status: "Inactive" }
            : u
        )
      );
      toast.success(
        count === 0
          ? "No active Member accounts to deactivate."
          : `Deactivated ${count} unused Member account${count === 1 ? "" : "s"}.`
      );
    } finally {
      setIsBulkDeactivating(false);
    }
  }

  const pendingUsers = users.filter((u) => u.approval_status === "pending");
  const memberAccounts = users.filter((u) => u.role === "member");
  const activeMemberAccountsCount = memberAccounts.filter(
    (u) => u.status === "Active"
  ).length;
  const visibleUsers = (
    tab === "pending"
      ? pendingUsers
      : tab === "member-audit"
        ? memberAccounts
        : users
  ).filter(
    (u) =>
      u.username.toLowerCase().includes(search.trim().toLowerCase()) ||
      (u.full_name ?? "").toLowerCase().includes(search.trim().toLowerCase())
  );

  const usersSlice = useListSlice(visibleUsers, `users-${tab}-${search}`);
  const logsSlice = useListSlice(auditLogs, `audit-${tab}`);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Accounts &amp; Roles
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage login access and permissions, not membership records.
        </p>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={tab === "pending" ? "default" : "outline"}
            size="sm"
            onClick={() => setTab("pending")}
          >
            Pending Requests
            <span className="ml-1.5 rounded-full bg-background/20 px-1.5 py-0.5 text-xs tabular-nums">
              {pendingUsers.length}
            </span>
          </Button>
          <Button
            variant={tab === "all" ? "default" : "outline"}
            size="sm"
            onClick={() => setTab("all")}
          >
            All Accounts
            <span className="ml-1.5 rounded-full bg-background/20 px-1.5 py-0.5 text-xs tabular-nums">
              {users.length}
            </span>
          </Button>
          <Button
            variant={tab === "member-audit" ? "default" : "outline"}
            size="sm"
            onClick={() => setTab("member-audit")}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Member Accounts Audit
            <span className="ml-1.5 rounded-full bg-background/20 px-1.5 py-0.5 text-xs tabular-nums">
              {memberAccounts.length}
            </span>
          </Button>
          <Button
            variant={tab === "audit" ? "default" : "outline"}
            size="sm"
            onClick={() => setTab("audit")}
          >
            <History className="h-3.5 w-3.5" />
            Audit Logs
          </Button>
        </div>

        {tab !== "audit" && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search name or username..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        )}
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-4 py-1">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-8 w-32" />
              <Skeleton className="hidden h-8 w-32 sm:block" />
              <Skeleton className="ml-auto h-8 w-20" />
            </div>
          ))}
        </div>
      ) : tab === "audit" ? (
        <>
          <ListScrollViewport
            mode={logsSlice.mode}
            hasMore={logsSlice.hasMore}
            onLoadMore={logsSlice.loadMore}
          >
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
              {logsSlice.visibleItems.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  No audit log entries recorded yet.
                </div>
              ) : (
                <>
                  {/* Mobile Audit Cards */}
                  <div className="divide-y divide-border md:hidden">
                    {logsSlice.visibleItems.map((log) => (
                      <div key={log.id} className="space-y-1.5 p-4 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline">{log.action}</Badge>
                          <span className="text-xs text-muted-foreground">
                            {new Date(log.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-xs">
                          By{" "}
                          <span className="font-semibold">
                            @{log.performed_by_username}
                          </span>
                          {log.target_username
                            ? ` → @${log.target_username}`
                            : ""}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Audit Table */}
                  <div className="hidden md:block">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/40 hover:bg-muted/40">
                          <TableHead>Action</TableHead>
                          <TableHead>Performed By</TableHead>
                          <TableHead>Target Account</TableHead>
                          <TableHead>Timestamp</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {logsSlice.visibleItems.map((log) => (
                          <TableRow key={log.id}>
                            <TableCell>
                              <Badge variant="outline">{log.action}</Badge>
                            </TableCell>
                            <TableCell className="font-medium">
                              @{log.performed_by_username}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {log.target_username
                                ? `@${log.target_username}`
                                : "—"}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {new Date(log.created_at).toLocaleString()}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </div>
          </ListScrollViewport>

          <ListFooterControls
            mode={logsSlice.mode}
            pageSize={logsSlice.pageSize}
            currentPage={logsSlice.currentPage}
            totalPages={logsSlice.totalPages}
            totalItems={logsSlice.totalItems}
            visibleCount={logsSlice.visibleItems.length}
            hasMore={logsSlice.hasMore}
            onPageChange={logsSlice.setPage}
            onPageSizeChange={logsSlice.setPageSize}
            onLoadMore={logsSlice.loadMore}
          />
        </>
      ) : visibleUsers.length === 0 ? (
        <div className="space-y-4">
          {tab === "member-audit" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
              <div>
                <p className="font-semibold">
                  Members With Accounts Audit Report
                </p>
                <p className="text-xs text-muted-foreground">
                  No accounts with Role = Member were found. Members exist
                  exclusively in the People database.
                </p>
              </div>
            </div>
          )}
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Users className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold">
              {tab === "pending"
                ? "No pending requests"
                : tab === "member-audit"
                  ? "No Member accounts found"
                  : "No accounts found"}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              {tab === "pending"
                ? "All account requests have been reviewed."
                : tab === "member-audit"
                  ? "No accounts currently have the legacy Member role."
                  : "Try adjusting your search query."}
            </p>
          </div>
        </div>
      ) : (
        <>
          {tab === "member-audit" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold">
                  Members With Accounts Audit Report
                </p>
                <p className="text-xs text-muted-foreground">
                  Recommended: Deactivate unused Member accounts. Members belong
                  to the People database and should not hold login access unless
                  promoted to a ministry role.
                </p>
              </div>
              {activeMemberAccountsCount > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isBulkDeactivating}
                  onClick={handleBulkDeactivateMembers}
                >
                  {isBulkDeactivating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Power className="h-3.5 w-3.5" />
                  )}
                  Deactivate All Active ({activeMemberAccountsCount})
                </Button>
              )}
            </div>
          )}
          <ListScrollViewport
            mode={usersSlice.mode}
            hasMore={usersSlice.hasMore}
            onLoadMore={usersSlice.loadMore}
          >
            {/* Mobile User Cards */}
            <div className="grid gap-3 md:hidden">
              {usersSlice.visibleItems.map((user) => {
                const isSelf = user.id === currentAdminId;
                const isBusy = busyId === user.id;
                const badge = APPROVAL_BADGE[user.approval_status];
                const isLevelScoped =
                  user.role === "level_pastor" || user.role === "level_head";

                return (
                  <div
                    key={user.id}
                    className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          {user.full_name || user.username}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          @{user.username}
                        </p>
                      </div>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <Select
                        value={user.role}
                        disabled={isBusy || isSelf}
                        onValueChange={(val) =>
                          handleUpdate(
                            user.id,
                            { role: val as UserRole },
                            `Updated ${user.username}'s role to ${ROLE_LABELS[val as UserRole]}.`
                          )
                        }
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {user.role === "member" && (
                            <SelectItem value="member" disabled>
                              Member (Legacy)
                            </SelectItem>
                          )}
                          {ACCOUNT_ROLES.map((r) => (
                            <SelectItem key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Select
                        value={user.assigned_cross_zone}
                        disabled={isBusy}
                        onValueChange={(val) =>
                          handleUpdate(
                            user.id,
                            { assigned_cross_zone: val as CrossZone },
                            `Assigned ${user.username} to ${val}.`
                          )
                        }
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CROSS_ZONES.map((zone) => (
                            <SelectItem key={zone} value={zone}>
                              {zone}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Select
                        value={user.assigned_ministry ?? "all"}
                        disabled={isBusy || !isLevelScoped}
                        onValueChange={(val) =>
                          handleUpdate(
                            user.id,
                            {
                              assigned_ministry:
                                val === "all"
                                  ? null
                                  : (val as AssignedMinistry),
                            },
                            `Updated ${user.username}'s assigned ministry.`
                          )
                        }
                      >
                        <SelectTrigger className="h-9">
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

                    <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
                      {tab === "member-audit" ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() =>
                              handleUpdate(
                                user.id,
                                { status: "Active", approval_status: "approved" },
                                `Kept @${user.username}'s account active.`
                              )
                            }
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            Keep Account
                          </Button>
                          {user.status === "Active" && (
                            <Button
                              size="sm"
                              disabled={isBusy}
                              onClick={() =>
                                handleUpdate(
                                  user.id,
                                  { status: "Inactive" },
                                  `Deactivated @${user.username}.`
                                )
                              }
                            >
                              <Power className="h-3.5 w-3.5" />
                              Deactivate
                            </Button>
                          )}
                          {!isSelf && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              disabled={isBusy}
                              onClick={() => setDeleteTarget(user)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </Button>
                          )}
                        </>
                      ) : (
                        <>
                          {user.approval_status !== "approved" && (
                            <Button
                              size="sm"
                              disabled={isBusy}
                              onClick={() =>
                                handleUpdate(
                                  user.id,
                                  { approval_status: "approved" },
                                  `${user.username} has been approved.`
                                )
                              }
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              Accept
                            </Button>
                          )}
                          {!isSelf && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() =>
                                handleUpdate(
                                  user.id,
                                  {
                                    status:
                                      user.status === "Active"
                                        ? "Inactive"
                                        : "Active",
                                  },
                                  user.status === "Active"
                                    ? `Deactivated @${user.username}.`
                                    : `Activated @${user.username}.`
                                )
                              }
                            >
                              <Power className="h-3.5 w-3.5" />
                              {user.status === "Active"
                                ? "Deactivate"
                                : "Activate"}
                            </Button>
                          )}
                          {!isSelf && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              disabled={isBusy}
                              onClick={() => setDeleteTarget(user)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop User Table */}
            <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-xs md:block">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead>User</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Assigned Cross Zone</TableHead>
                    <TableHead>Assigned Ministry</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usersSlice.visibleItems.map((user) => {
                    const isSelf = user.id === currentAdminId;
                    const isBusy = busyId === user.id;
                    const badge = APPROVAL_BADGE[user.approval_status];
                    const isLevelScoped =
                      user.role === "level_pastor" || user.role === "level_head";

                    return (
                      <TableRow key={user.id}>
                        <TableCell className="font-medium">
                          <div>
                            <div className="flex items-center gap-2">
                              <span>{user.full_name || user.username}</span>
                              {isSelf && (
                                <Badge variant="outline" className="text-[10px]">
                                  You
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              @{user.username}
                            </p>
                          </div>
                        </TableCell>

                        <TableCell>
                          <Select
                            value={user.role}
                            disabled={isBusy || isSelf}
                            onValueChange={(val) =>
                              handleUpdate(
                                user.id,
                                { role: val as UserRole },
                                `Updated ${user.username}'s role to ${ROLE_LABELS[val as UserRole]}.`
                              )
                            }
                          >
                            <SelectTrigger className="h-8 w-[145px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {user.role === "member" && (
                                <SelectItem value="member" disabled>
                                  Member (Legacy)
                                </SelectItem>
                              )}
                              {ACCOUNT_ROLES.map((r) => (
                                <SelectItem key={r} value={r}>
                                  <span className="inline-flex items-center gap-1.5">
                                    {r === "admin" && (
                                      <Shield className="h-3 w-3 text-primary" />
                                    )}
                                    {ROLE_LABELS[r]}
                                  </span>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>

                        <TableCell>
                          <Select
                            value={user.assigned_cross_zone}
                            disabled={isBusy}
                            onValueChange={(val) =>
                              handleUpdate(
                                user.id,
                                { assigned_cross_zone: val as CrossZone },
                                `Assigned ${user.username} to ${val}.`
                              )
                            }
                          >
                            <SelectTrigger className="h-8 w-[155px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {CROSS_ZONES.map((zone) => (
                                <SelectItem key={zone} value={zone}>
                                  {zone}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>

                        <TableCell>
                          <Select
                            value={user.assigned_ministry ?? "all"}
                            disabled={isBusy || !isLevelScoped}
                            onValueChange={(val) =>
                              handleUpdate(
                                user.id,
                                {
                                  assigned_ministry:
                                    val === "all"
                                      ? null
                                      : (val as AssignedMinistry),
                                },
                                `Updated ${user.username}'s assigned ministry.`
                              )
                            }
                          >
                            <SelectTrigger className="h-8 w-[165px]">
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
                        </TableCell>

                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={badge.variant}>{badge.label}</Badge>
                            {user.status === "Inactive" && (
                              <Badge variant="secondary">Inactive</Badge>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {tab === "member-audit" ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleUpdate(
                                      user.id,
                                      {
                                        status: "Active",
                                        approval_status: "approved",
                                      },
                                      `Kept @${user.username}'s account active.`
                                    )
                                  }
                                >
                                  <UserCheck className="h-3.5 w-3.5" />
                                  Keep Account
                                </Button>
                                {user.status === "Active" && (
                                  <Button
                                    size="sm"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleUpdate(
                                        user.id,
                                        { status: "Inactive" },
                                        `Deactivated @${user.username}.`
                                      )
                                    }
                                  >
                                    <Power className="h-3.5 w-3.5" />
                                    Deactivate
                                  </Button>
                                )}
                                {!isSelf && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                    disabled={isBusy}
                                    onClick={() => setDeleteTarget(user)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete
                                  </Button>
                                )}
                              </>
                            ) : (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setQrTarget(user)}
                                  title="Generate QR Card"
                                >
                                  <QrCode className="h-3.5 w-3.5" />
                                  QR
                                </Button>
                                {user.approval_status !== "approved" && (
                                  <Button
                                    size="sm"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleUpdate(
                                        user.id,
                                        { approval_status: "approved" },
                                        `${user.username} has been approved.`
                                      )
                                    }
                                  >
                                    {isBusy ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Check className="h-3.5 w-3.5" />
                                    )}
                                    Accept
                                  </Button>
                                )}
                                {!isSelf && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={isBusy}
                                    title={
                                      user.status === "Active"
                                        ? "Deactivate Account"
                                        : "Activate Account"
                                    }
                                    onClick={() =>
                                      handleUpdate(
                                        user.id,
                                        {
                                          status:
                                            user.status === "Active"
                                              ? "Inactive"
                                              : "Active",
                                        },
                                        user.status === "Active"
                                          ? `Deactivated @${user.username}.`
                                          : `Activated @${user.username}.`
                                      )
                                    }
                                  >
                                    <Power className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                                {user.approval_status === "pending" && !isSelf && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                    disabled={isBusy}
                                    onClick={() => setDeclineTarget(user)}
                                  >
                                    <X className="h-3.5 w-3.5" />
                                    Decline
                                  </Button>
                                )}
                                {!isSelf && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                    disabled={isBusy}
                                    title="Delete Account"
                                    onClick={() => setDeleteTarget(user)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </ListScrollViewport>

          <ListFooterControls
            mode={usersSlice.mode}
            pageSize={usersSlice.pageSize}
            currentPage={usersSlice.currentPage}
            totalPages={usersSlice.totalPages}
            totalItems={usersSlice.totalItems}
            visibleCount={usersSlice.visibleItems.length}
            hasMore={usersSlice.hasMore}
            onPageChange={usersSlice.setPage}
            onPageSizeChange={usersSlice.setPageSize}
            onLoadMore={usersSlice.loadMore}
          />
        </>
      )}

      {/* Confirm Delete Account Dialog */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete System Account?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete the login account for{" "}
              <span className="font-semibold text-foreground">
                {deleteTarget?.full_name || deleteTarget?.username}
              </span>{" "}
              (@{deleteTarget?.username})? Their People record (if any) will
              remain in the People database, but they will no longer be able to
              log in.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(busyId)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={Boolean(busyId)}
              onClick={(e) => {
                e.preventDefault();
                if (deleteTarget) {
                  void handleDeleteAccount(deleteTarget);
                }
              }}
            >
              {busyId && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete Account
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Decline Dialog */}
      <AlertDialog
        open={Boolean(declineTarget)}
        onOpenChange={(open) => {
          if (!open) setDeclineTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Decline User Access?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to decline{" "}
              <span className="font-semibold text-foreground">
                {declineTarget?.full_name || declineTarget?.username}
              </span>
              ? They will not be able to access GGM CMS unless approved later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(busyId)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={Boolean(busyId)}
              onClick={async (e) => {
                e.preventDefault();
                if (!declineTarget) return;
                const target = declineTarget;
                await handleUpdate(
                  target.id,
                  { approval_status: "rejected" },
                  `${target.username} has been declined.`
                );
                setDeclineTarget(null);
              }}
            >
              Decline
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Admin Generate User QR Dialog */}
      <Dialog
        open={Boolean(qrTarget)}
        onOpenChange={(open) => {
          if (!open) setQrTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              User Attendance QR Card
            </DialogTitle>
            <DialogDescription>
              {qrTarget
                ? `CR80 QR card for ${qrTarget.full_name || qrTarget.username} (@${qrTarget.username}).`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {qrTarget && (
            <QrIdCard
              identityKind="profile"
              identityId={qrTarget.id}
              fullName={qrTarget.full_name || qrTarget.username}
              personalLevel={
                qrTarget.personal_level ?? qrTarget.assigned_level ?? "Member"
              }
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
