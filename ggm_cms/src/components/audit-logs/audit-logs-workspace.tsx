"use client";

import * as React from "react";
import {
  Download,
  History,
  Loader2,
  RefreshCw,
  Search,
  Shield,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  ListFooterControls,
  ListScrollViewport,
  useListSlice,
} from "@/components/ui/list-container";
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
import { fetchAuditLogsAction } from "@/app/(dashboard)/audit-logs/actions";
import {
  AUDIT_ACTIONS,
  type AuditAction,
  type AuditLog,
} from "@/types/auth";

interface AuditLogsWorkspaceProps {
  initialLogs: AuditLog[];
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDetailsSummary(details: Record<string, unknown> | null): string {
  if (!details) return "—";
  const entries = Object.entries(details).filter(
    ([, val]) => val !== null && val !== undefined && val !== ""
  );
  if (entries.length === 0) return "—";
  return entries
    .map(([key, val]) => {
      const label = key.replace(/_/g, " ");
      const valueStr =
        typeof val === "object" ? JSON.stringify(val) : String(val);
      return `${label}: ${valueStr}`;
    })
    .join(" • ");
}

function getActionBadgeVariant(
  action: AuditAction
): "default" | "secondary" | "destructive" | "outline" {
  if (action === "Account Deactivated" || action === "Person Deleted") {
    return "destructive";
  }
  if (
    action === "Account Created" ||
    action === "Account Activated" ||
    action === "Person Created"
  ) {
    return "default";
  }
  if (
    action === "Role Changed" ||
    action === "Password Reset" ||
    action === "Person Updated"
  ) {
    return "secondary";
  }
  return "outline";
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function AuditLogsWorkspace({ initialLogs }: AuditLogsWorkspaceProps) {
  const [logs, setLogs] = React.useState<AuditLog[]>(initialLogs);
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [actionFilter, setActionFilter] = React.useState<AuditAction | "all">(
    "all"
  );
  const [isLoading, setIsLoading] = React.useState(false);
  const [selectedLog, setSelectedLog] = React.useState<AuditLog | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadLogs = React.useCallback(async () => {
    setIsLoading(true);
    const res = await fetchAuditLogsAction({
      search: debouncedSearch,
      action: actionFilter,
    });
    setIsLoading(false);

    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to load audit logs.");
      return;
    }
    setLogs(res.data);
  }, [debouncedSearch, actionFilter]);

  const isFirstRender = React.useRef(true);
  const initialCountRef = React.useRef(initialLogs.length);
  React.useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      if (initialCountRef.current > 0) {
        return;
      }
    }

    let cancelled = false;
    void fetchAuditLogsAction({
      search: debouncedSearch,
      action: actionFilter,
    }).then((res) => {
      if (cancelled) return;
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load audit logs.");
        return;
      }
      setLogs(res.data);
    });

    return () => {
      cancelled = true;
    };
  }, [debouncedSearch, actionFilter]);

  const slice = useListSlice(logs, `${debouncedSearch}|${actionFilter}`);

  function handleExportCsv() {
    const headers = [
      "Timestamp",
      "Action",
      "Performed By",
      "Target User",
      "Details",
    ];
    const lines = [
      headers.map(escapeCsvCell).join(","),
      ...logs.map((log) =>
        [
          formatTimestamp(log.created_at),
          log.action,
          log.performed_by_username,
          log.target_username ?? "—",
          formatDetailsSummary(log.details),
        ]
          .map(escapeCsvCell)
          .join(",")
      ),
    ];

    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ggm-audit-logs.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Audit Logs
            </h1>
            {isLoading && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            )}
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Shield className="h-3.5 w-3.5" />
            Account &amp; role activity history &bull; Admin Only
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadLogs}
            disabled={isLoading}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={logs.length === 0}
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search by actor, target username, or action..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9"
            aria-label="Search audit logs"
          />
        </div>

        <div className="w-full sm:w-56">
          <Select
            value={actionFilter}
            onValueChange={(v) => setActionFilter(v as AuditAction | "all")}
          >
            <SelectTrigger aria-label="Filter by action">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Actions</SelectItem>
              {AUDIT_ACTIONS.map((action) => (
                <SelectItem key={action} value={action}>
                  {action}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Results */}
      {logs.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No audit log entries match your current filter.
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ListScrollViewport
            mode={slice.mode}
            hasMore={slice.hasMore}
            onLoadMore={slice.loadMore}
          >
            {/* Mobile Card List */}
            <div className="divide-y divide-border md:hidden">
              {slice.visibleItems.map((log) => (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => setSelectedLog(log)}
                  className="w-full space-y-1.5 p-4 text-left transition-colors hover:bg-accent/50 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant={getActionBadgeVariant(log.action)}>
                      {log.action}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">
                      {formatTimestamp(log.created_at)}
                    </span>
                  </div>
                  <p className="text-sm">
                    <span className="font-semibold">
                      {log.performed_by_username}
                    </span>
                    {log.target_username && (
                      <>
                        <span className="text-muted-foreground"> &rarr; </span>
                        <span className="font-medium">
                          {log.target_username}
                        </span>
                      </>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatDetailsSummary(log.details)}
                  </p>
                </button>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Performed By</TableHead>
                    <TableHead>Target User</TableHead>
                    <TableHead>Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {slice.visibleItems.map((log) => (
                    <TableRow
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className="cursor-pointer hover:bg-accent/50"
                    >
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatTimestamp(log.created_at)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={getActionBadgeVariant(log.action)}>
                          {log.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-medium">
                        {log.performed_by_username}
                      </TableCell>
                      <TableCell>
                        {log.target_username ?? (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                        {formatDetailsSummary(log.details)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </ListScrollViewport>

          <ListFooterControls
            mode={slice.mode}
            pageSize={slice.pageSize}
            currentPage={slice.currentPage}
            totalPages={slice.totalPages}
            totalItems={slice.totalItems}
            visibleCount={slice.visibleItems.length}
            hasMore={slice.hasMore}
            onPageChange={slice.setPage}
            onPageSizeChange={slice.setPageSize}
            onLoadMore={slice.loadMore}
          />
        </Card>
      )}

      {/* Log Details Dialog */}
      <Dialog
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{selectedLog?.action}</DialogTitle>
            <DialogDescription>
              {selectedLog ? formatTimestamp(selectedLog.created_at) : ""}
            </DialogDescription>
          </DialogHeader>
          {selectedLog && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/40 p-3">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    Performed By
                  </p>
                  <p className="font-semibold">
                    {selectedLog.performed_by_username}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    Target User
                  </p>
                  <p className="font-semibold">
                    {selectedLog.target_username ?? "—"}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  Event Details
                </p>
                <pre className="max-h-60 overflow-auto rounded-lg border border-border bg-muted/40 p-3 text-xs">
                  {JSON.stringify(selectedLog.details ?? {}, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
