"use client";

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
import { ROLE_LABELS, type UserProfile } from "@/types/auth";

interface MinistersTableProps {
  ministers: UserProfile[];
  isLoading: boolean;
  canEditMinister: (minister: UserProfile) => boolean;
  onView: (minister: UserProfile) => void;
  onEdit: (minister: UserProfile) => void;
  onToggleStatus: (minister: UserProfile) => void;
}

export function MinistersTable({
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
        <div className="grid gap-3 md:hidden">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="space-y-3 rounded-xl border border-border bg-card p-4"
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-2/3" />
              </div>
              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-8 w-16" />
              </div>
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
      {/* Mobile-first Card List */}
      <div className="grid gap-3 md:hidden">
        {ministers.map((minister) => {
          const editable = canEditMinister(minister);
          const isActive = minister.status === "Active";
          const displayName = minister.full_name || minister.username;

          return (
            <div
              key={minister.id}
              className="rounded-xl border border-border bg-card p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-semibold leading-snug">{displayName}</h4>
                  <p className="text-xs text-muted-foreground">
                    @{minister.username} &bull; {ROLE_LABELS[minister.role]}
                  </p>
                </div>
                <Badge variant={isActive ? "success" : "secondary"}>
                  {minister.status}
                </Badge>
              </div>

              <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                <div className="flex items-center justify-between">
                  <span>Cross Zone</span>
                  <span className="font-medium text-foreground">
                    {minister.assigned_cross_zone}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Level</span>
                  <Badge variant="secondary">
                    {minister.assigned_level || "All / None"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between">
                  <span>Mobile</span>
                  <span className="font-medium text-foreground">
                    {minister.mobile_number || "—"}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-border pt-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onView(minister)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  View
                </Button>
                {editable && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onEdit(minister)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onToggleStatus(minister)}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {isActive ? "Deactivate" : "Activate"}
                    </Button>
                  </>
                )}
              </div>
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
              <TableHead>Cross Zone</TableHead>
              <TableHead>Level</TableHead>
              <TableHead>Mobile Number</TableHead>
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
                    <Badge variant="outline">
                      {ROLE_LABELS[minister.role]}
                    </Badge>
                  </TableCell>
                  <TableCell>{minister.assigned_cross_zone}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {minister.assigned_level || "All / None"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {minister.mobile_number || "—"}
                  </TableCell>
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
}
