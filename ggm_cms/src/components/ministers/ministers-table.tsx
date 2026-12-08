"use client";

import * as React from "react";
import { Eye, Pencil, Power, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getUserRoles, ROLE_LABELS, type UserProfile } from "@/types/auth";

interface MinistersTableProps {
  ministers: UserProfile[];
  isLoading: boolean;
  canEditMinister: (minister: UserProfile) => boolean;
  onView: (minister: UserProfile) => void;
  onEdit: (minister: UserProfile) => void;
  onToggleStatus: (minister: UserProfile) => void;
}

export const MinistersTable = React.memo(function MinistersTable({
  ministers,
  isLoading,
  canEditMinister,
  onView,
  onEdit,
  onToggleStatus,
}: MinistersTableProps) {
  if (isLoading) {
    return (
      <>
        {/* Mobile Card Skeletons */}
        <div className="grid gap-2.5 md:hidden">
          {Array.from({ length: 4 }).map((_, idx) => (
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

        {/* Desktop Table Skeletons */}
        <div className="hidden space-y-3 rounded-xl border border-border bg-card p-4 md:block">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-4 py-1">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-24" />
              <Skeleton className="ml-auto h-8 w-24" />
            </div>
          ))}
        </div>
      </>
    );
  }

  if (ministers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-base font-semibold">No accounts found</h3>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          No ministers or church workers match the current filters.
        </p>
      </div>
    );
  }

  return (
    <>
      {/* Mobile Compact Cards */}
      <div className="grid gap-2.5 md:hidden">
        {ministers.map((minister) => {
          const isActive = minister.status === "Active";
          const displayName = minister.full_name || minister.username;

          return (
            <div
              key={minister.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5 shadow-xs"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="truncate text-sm font-semibold leading-snug">
                    {displayName}
                  </h4>
                  <Badge variant={isActive ? "success" : "secondary"}>
                    {minister.status}
                  </Badge>
                </div>

                <p className="truncate text-xs text-muted-foreground">
                  {getUserRoles(minister)
                    .map((r) => ROLE_LABELS[r])
                    .join(", ")}{" "}
                  &bull;{" "}
                  {minister.assigned_ministry ||
                    minister.assigned_level ||
                    "All Ministries"}
                  {minister.personal_level
                    ? ` • ${minister.personal_level}`
                    : ""}
                </p>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => onView(minister)}
              >
                View
              </Button>
            </div>
          );
        })}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-xs md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>Full Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Personal Level</TableHead>
              <TableHead>Assigned Ministry</TableHead>
              <TableHead>Cross Zone</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ministers.map((minister) => {
              const editable = canEditMinister(minister);
              const isActive = minister.status === "Active";
              const displayName = minister.full_name || minister.username;

              return (
                <TableRow key={minister.id}>
                  <TableCell className="font-medium">
                    <div>
                      <p>{displayName}</p>
                      <p className="text-xs text-muted-foreground">
                        @{minister.username}
                        {minister.position_title
                          ? ` • ${minister.position_title}`
                          : ""}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {getUserRoles(minister).map((r) => (
                        <Badge key={r} variant="outline">
                          {ROLE_LABELS[r]}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>
                    {minister.personal_level ? (
                      <Badge variant="outline">{minister.personal_level}</Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {minister.assigned_ministry ||
                        minister.assigned_level ||
                        "All / None"}
                    </Badge>
                  </TableCell>
                  <TableCell>{minister.assigned_cross_zone}</TableCell>
                  <TableCell>
                    <Badge variant={isActive ? "success" : "secondary"}>
                      {minister.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onView(minister)}
                        title="View details"
                        aria-label={`View ${displayName}`}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      {editable && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onEdit(minister)}
                            title="Edit account"
                            aria-label={`Edit ${displayName}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onToggleStatus(minister)}
                            title={
                              isActive
                                ? "Deactivate account"
                                : "Activate account"
                            }
                            aria-label={
                              isActive
                                ? `Deactivate ${displayName}`
                                : `Activate ${displayName}`
                            }
                          >
                            <Power className="h-4 w-4" />
                          </Button>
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
    </>
  );
});
