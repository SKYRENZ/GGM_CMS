"use client";

import * as React from "react";
import { Loader2, Search, User, X } from "lucide-react";
import { toast } from "sonner";
import { fetchPersonProfileForDrilldownAction } from "@/app/(dashboard)/reports/custom-builder-actions";
import { ViewPersonModal } from "@/components/cross-zones/view-person-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { BuilderDrilldownRow } from "@/lib/supabase/custom-report-builder";
import type { Person } from "@/types/people";

interface BuilderDrilldownDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  rows: BuilderDrilldownRow[];
  isLoading: boolean;
}

function formatAttendanceDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const datePart = iso.slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function BuilderDrilldownDrawer({
  open,
  onOpenChange,
  title,
  subtitle,
  rows,
  isLoading,
}: BuilderDrilldownDrawerProps) {
  const [search, setSearch] = React.useState("");
  const [selectedPerson, setSelectedPerson] = React.useState<Person | null>(
    null
  );
  const [loadingPersonId, setLoadingPersonId] = React.useState<string | null>(
    null
  );

  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  function handleClose() {
    setSearch("");
    onOpenChange(false);
  }

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.personalLevel.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q) ||
        r.eventName.toLowerCase().includes(q) ||
        r.crossZone.toLowerCase().includes(q)
    );
  }, [rows, search]);

  async function handleOpenProfile(row: BuilderDrilldownRow) {
    if (!row.personId) {
      toast.info("No linked People profile for this record.");
      return;
    }
    setLoadingPersonId(row.personId);
    try {
      const res = await fetchPersonProfileForDrilldownAction(row.personId);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Unable to open person profile.");
        return;
      }
      setSelectedPerson(res.data);
    } finally {
      setLoadingPersonId(null);
    }
  }

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-[1050] flex justify-end">
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
          onClick={handleClose}
          aria-hidden="true"
        />

        {/* Mobile: Bottom sheet; Desktop: Right-side drawer */}
        <aside
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-x-0 bottom-0 z-[1060] flex max-h-[85vh] flex-col rounded-t-2xl border-t border-border bg-card shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-full md:max-w-2xl md:rounded-none md:border-l md:border-t-0"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-semibold">{title}</h2>
                {!isLoading && (
                  <Badge variant="secondary" className="tabular-nums text-xs">
                    {filtered.length}
                  </Badge>
                )}
              </div>
              {subtitle && (
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {subtitle}
                </p>
              )}
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8 shrink-0"
              onClick={handleClose}
              aria-label="Close details drawer"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="border-b border-border px-5 py-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, level, event, or Cross Zone..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {isLoading ? (
              <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading matching people...
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border py-12 text-center text-xs text-muted-foreground">
                No matching records found.
              </div>
            ) : (
              <>
                {/* Mobile Cards */}
                <div className="space-y-2.5 md:hidden">
                  {filtered.map((r) => (
                    <div
                      key={r.id}
                      className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        {r.personId ? (
                          <button
                            type="button"
                            onClick={() => void handleOpenProfile(r)}
                            className="flex items-center gap-1.5 font-semibold text-primary hover:underline cursor-pointer text-left"
                          >
                            {loadingPersonId === r.personId ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <User className="h-3 w-3 shrink-0" />
                            )}
                            <span>{r.fullName}</span>
                          </button>
                        ) : (
                          <span className="font-semibold">{r.fullName}</span>
                        )}
                        <Badge variant="outline" className="text-[10px]">
                          {r.crossZone}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                        <span>{r.personalLevel}</span>
                        <span>&bull;</span>
                        <span>{r.status}</span>
                        <span>&bull;</span>
                        <span>{r.eventName}</span>
                        <span>&bull;</span>
                        <span>{formatAttendanceDate(r.attendanceDate)}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Full Name</TableHead>
                        <TableHead className="text-xs">Personal Level</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                        <TableHead className="text-xs">Event Name</TableHead>
                        <TableHead className="text-xs">Attendance Date</TableHead>
                        <TableHead className="text-xs">Cross Zone</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="text-xs font-medium">
                            {r.personId ? (
                              <button
                                type="button"
                                onClick={() => void handleOpenProfile(r)}
                                className="inline-flex items-center gap-1.5 text-primary hover:underline cursor-pointer text-left"
                              >
                                {loadingPersonId === r.personId && (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                                <span>{r.fullName}</span>
                              </button>
                            ) : (
                              <span>{r.fullName}</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {r.personalLevel}
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge variant="secondary" className="text-[10px]">
                              {r.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-[160px] truncate text-xs">
                            {r.eventName}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {formatAttendanceDate(r.attendanceDate)}
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge
                              variant={
                                r.crossZone === "No Cross Zone"
                                  ? "outline"
                                  : "secondary"
                              }
                              className="text-[10px]"
                            >
                              {r.crossZone}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      <ViewPersonModal
        person={selectedPerson}
        open={Boolean(selectedPerson)}
        canEdit={false}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedPerson(null);
        }}
        onEdit={() => {}}
      />
    </>
  );
}
