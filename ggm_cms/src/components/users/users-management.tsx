"use client";

import * as React from "react";
import {
  Check,
  History,
  Loader2,
  QrCode,
  Search,
  Shield,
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
  ASSIGNED_MINISTRIES,
  ROLE_LABELS,
  USER_ROLES,
  type ApprovalStatus,
  type AssignedMinistry,
  type AuditLog,
  type UserProfile,
  type UserRole,
} from "@/types/auth";
import {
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
  const [qrTarget, setQrTarget] = React.useState<UserProfile | null>(null);
  const [tab, setTab] = React.useState<"pending" | "all" | "audit">("pending");
  const [search, setSearch] = React.useState("");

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

  const pendingUsers = users.filter((u) => u.approval_status === "pending");
  const visibleUsers = (tab === "pending" ? pendingUsers : users).filter(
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
          User Management
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review worker registrations, assign roles &amp; ministry scopes, and
          inspect account audit logs.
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
            All Users
            <span className="ml-1.5 rounded-full bg-background/20 px-1.5 py-0.5 text-xs tabular-nums">
              {users.length}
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
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Users className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold">
            {tab === "pending" ? "No pending requests" : "No users found"}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {tab === "pending"
              ? "All worker registrations have been reviewed."
              : "Try adjusting your search query."}
          </p>
        </div>
      ) : (
        <>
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
                          {USER_ROLES.map((r) => (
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

                    <div className="flex justify-end gap-2 border-t border-border pt-3">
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
                      {user.approval_status !== "rejected" && !isSelf && (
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
                              {USER_ROLES.map((r) => (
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
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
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
                            {user.approval_status !== "rejected" && !isSelf && (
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
