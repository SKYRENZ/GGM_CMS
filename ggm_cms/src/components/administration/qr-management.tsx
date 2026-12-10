"use client";

import * as React from "react";
import {
  CheckSquare,
  FileDown,
  History,
  Loader2,
  Printer,
  QrCode,
  Search,
  Square,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  fetchQrBulkDirectoryAction,
  recordQrPrintHistoryAction,
  type QrBulkDirectoryData,
  type QrBulkPersonItem,
} from "@/app/(dashboard)/attendance/actions";
import { generateQrBulkPdf, type QrPrintLayout } from "@/lib/attendance/qr-pdf";
import { cn } from "@/lib/utils";
import { LEVELS, STATUSES } from "@/types/people";

interface PrintHistoryEntry {
  id: string;
  layout: QrPrintLayout;
  count: number;
  filterSummary: string;
  createdAt: string;
}

const PRINT_HISTORY_STORAGE_KEY = "ggm_qr_print_history_v1";
const EMPTY_PRINT_HISTORY: PrintHistoryEntry[] = [];
const historyListeners = new Set<() => void>();
let cachedHistoryRaw: string | null | undefined;
let cachedHistoryList: PrintHistoryEntry[] = EMPTY_PRINT_HISTORY;

function getHistorySnapshot(): PrintHistoryEntry[] {
  if (typeof window === "undefined") return EMPTY_PRINT_HISTORY;
  try {
    const raw = window.localStorage.getItem(PRINT_HISTORY_STORAGE_KEY);
    if (raw === cachedHistoryRaw) return cachedHistoryList;
    cachedHistoryRaw = raw;
    if (!raw) {
      cachedHistoryList = EMPTY_PRINT_HISTORY;
      return cachedHistoryList;
    }
    const parsed = JSON.parse(raw);
    cachedHistoryList = Array.isArray(parsed)
      ? (parsed as PrintHistoryEntry[])
      : EMPTY_PRINT_HISTORY;
    return cachedHistoryList;
  } catch {
    return EMPTY_PRINT_HISTORY;
  }
}

function getServerHistorySnapshot(): PrintHistoryEntry[] {
  return EMPTY_PRINT_HISTORY;
}

function subscribeHistory(listener: () => void): () => void {
  historyListeners.add(listener);
  return () => {
    historyListeners.delete(listener);
  };
}

function appendPrintHistory(entry: PrintHistoryEntry): void {
  const next = [entry, ...getHistorySnapshot()].slice(0, 30);
  const serialized = JSON.stringify(next);
  cachedHistoryRaw = serialized;
  cachedHistoryList = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PRINT_HISTORY_STORAGE_KEY, serialized);
    } catch {
      // Ignore quota errors
    }
  }
  for (const listener of historyListeners) {
    listener();
  }
}

export function QrManagement() {
  const [subTab, setSubTab] = React.useState<"generate" | "history">(
    "generate"
  );
  const [directory, setDirectory] = React.useState<QrBulkDirectoryData | null>(
    null
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [isGenerating, setIsGenerating] = React.useState(false);

  // Filters
  const [churchFilter, setChurchFilter] = React.useState<string>("all");
  const [zoneFilter, setZoneFilter] = React.useState<string>("all");
  const [churchLevelFilter, setChurchLevelFilter] =
    React.useState<string>("all");
  const [personalLevelFilter, setPersonalLevelFilter] =
    React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [search, setSearch] = React.useState("");

  // Selection & Layout
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [layout, setLayout] = React.useState<QrPrintLayout>("sheet");
  const history = React.useSyncExternalStore(
    subscribeHistory,
    getHistorySnapshot,
    getServerHistorySnapshot
  );

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      const res = await fetchQrBulkDirectoryAction();
      if (cancelled) return;
      setIsLoading(false);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load QR directory.");
        return;
      }
      setDirectory(res.data);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const availableZones = React.useMemo(() => {
    if (!directory) return [];
    if (churchFilter !== "all") {
      return (
        directory.churches
          .find((c) => c.id === churchFilter)
          ?.cross_zones.map((z) => z.name) ?? []
      );
    }
    return directory.churches.flatMap((c) => c.cross_zones.map((z) => z.name));
  }, [churchFilter, directory]);

  const churchZoneSet = React.useMemo(() => {
    if (!directory || churchFilter === "all") return null;
    const ch = directory.churches.find((c) => c.id === churchFilter);
    return new Set(ch?.cross_zones.map((z) => z.name) ?? []);
  }, [churchFilter, directory]);

  const filteredPeople = React.useMemo(() => {
    if (!directory) return [];
    const q = search.trim().toLowerCase();
    return directory.people.filter((p) => {
      if (churchZoneSet && (!p.cross_zone || !churchZoneSet.has(p.cross_zone))) {
        return false;
      }
      if (zoneFilter !== "all" && p.cross_zone !== zoneFilter) return false;
      if (
        churchLevelFilter !== "all" &&
        !p.church_level_ids.includes(churchLevelFilter)
      ) {
        return false;
      }
      if (personalLevelFilter !== "all" && p.level !== personalLevelFilter) {
        return false;
      }
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (
        q &&
        !p.full_name.toLowerCase().includes(q) &&
        !(p.cross_zone ?? "").toLowerCase().includes(q) &&
        !p.level.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    churchLevelFilter,
    churchZoneSet,
    directory,
    personalLevelFilter,
    search,
    statusFilter,
    zoneFilter,
  ]);

  const selectedPeople = React.useMemo(() => {
    if (!directory) return [];
    return directory.people.filter((p) => selectedIds.has(p.id));
  }, [directory, selectedIds]);

  function togglePerson(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllFiltered() {
    setSelectedIds(new Set(filteredPeople.map((p) => p.id)));
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  async function runGeneratePdf(
    targets: QrBulkPersonItem[],
    filterSummary: string,
    filenamePrefix: string
  ) {
    if (targets.length === 0) {
      toast.error("Select at least one person to generate QR IDs.");
      return;
    }

    setIsGenerating(true);
    try {
      await generateQrBulkPdf(targets, layout, filenamePrefix);
      const count = layout === "single" ? 1 : targets.length;
      const entry: PrintHistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        layout,
        count,
        filterSummary,
        createdAt: new Date().toISOString(),
      };
      appendPrintHistory(entry);
      void recordQrPrintHistoryAction({
        layout,
        count,
        filterSummary,
      });
      toast.success(`Generated PDF with ${count} QR ID${count === 1 ? "" : "s"}.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate QR PDF."
      );
    } finally {
      setIsGenerating(false);
    }
  }

  function handlePresetBulk(
    label: string,
    predicate: (p: QrBulkPersonItem) => boolean,
    slug: string
  ) {
    if (!directory) return;
    const matches = directory.people.filter(predicate);
    if (matches.length === 0) {
      toast.info(`No records matched "${label}".`);
      return;
    }
    setSelectedIds(new Set(matches.map((p) => p.id)));
    void runGeneratePdf(matches, label, slug);
  }

  return (
    <div className="space-y-5">
      {/* Header & Sub-Tabs */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <QrCode className="h-5 w-5 text-primary" />
              QR Management
            </CardTitle>
            <CardDescription>
              Generate, bulk print, and track CR80 Portrait &amp; A4 Sheet PDF
              attendance QR cards.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={subTab === "generate" ? "default" : "outline"}
              onClick={() => setSubTab("generate")}
              className="gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" />
              Generate &amp; Bulk Print
            </Button>
            <Button
              type="button"
              size="sm"
              variant={subTab === "history" ? "default" : "outline"}
              onClick={() => setSubTab("history")}
              className="gap-1.5"
            >
              <History className="h-3.5 w-3.5" />
              Print History ({history.length})
            </Button>
          </div>
        </CardHeader>
      </Card>

      {subTab === "generate" && (
        <>
          {/* Quick Bulk Actions */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Zap className="h-4 w-4 text-primary" />
                Bulk Actions
              </CardTitle>
              <CardDescription className="text-xs">
                One-click PDF generation for ministry groups and deployments.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isLoading || isGenerating}
                onClick={() =>
                  handlePresetBulk(
                    "All Youth IDs",
                    (p) => p.level === "Youth",
                    "youth-qr-ids"
                  )
                }
              >
                Generate All Youth IDs
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isLoading || isGenerating}
                onClick={() =>
                  handlePresetBulk(
                    "All Bethel IDs",
                    (p) => p.cross_zone === "Bethel",
                    "bethel-qr-ids"
                  )
                }
              >
                Generate All Bethel IDs
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isLoading || isGenerating}
                onClick={() =>
                  handlePresetBulk(
                    "All Member IDs",
                    (p) => p.status === "Member",
                    "member-qr-ids"
                  )
                }
              >
                Generate All Member IDs
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={isLoading || isGenerating || filteredPeople.length === 0}
                onClick={() =>
                  void runGeneratePdf(
                    filteredPeople,
                    `Filtered (${filteredPeople.length})`,
                    "filtered-qr-ids"
                  )
                }
              >
                Generate Filtered ({filteredPeople.length})
              </Button>
            </CardContent>
          </Card>

          {/* Filters, Layout & Person Selection */}
          <Card>
            <CardHeader className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">
                    Person Selection &amp; PDF Layout
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Filter by Church, Cross Zone, Church Level, Personal Level,
                    or Status, then choose your PDF layout.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={layout}
                    onValueChange={(v) => setLayout(v as QrPrintLayout)}
                  >
                    <SelectTrigger className="h-9 w-56 text-xs font-medium">
                      <SelectValue placeholder="Layout Option" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sheet">
                        Sheet Layout (A4 · 8 IDs/page)
                      </SelectItem>
                      <SelectItem value="pvc">
                        PVC Card Layout (CR80 Portrait)
                      </SelectItem>
                      <SelectItem value="single">
                        Single ID (CR80 Portrait)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isGenerating || selectedPeople.length === 0}
                    onClick={() =>
                      void runGeneratePdf(
                        selectedPeople,
                        `Selected (${selectedPeople.length})`,
                        "selected-qr-ids"
                      )
                    }
                    className="gap-1.5"
                  >
                    {isGenerating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" />
                    )}
                    Generate PDF ({selectedPeople.length})
                  </Button>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                <Select
                  value={churchFilter}
                  onValueChange={(v) => {
                    setChurchFilter(v);
                    setZoneFilter("all");
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Church" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Churches</SelectItem>
                    {directory?.churches.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={zoneFilter} onValueChange={setZoneFilter}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Cross Zone" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Cross Zones</SelectItem>
                    {availableZones.map((z) => (
                      <SelectItem key={z} value={z}>
                        {z}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={churchLevelFilter}
                  onValueChange={setChurchLevelFilter}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Church Level" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Church Levels</SelectItem>
                    {directory?.churchLevels.map((cl) => (
                      <SelectItem key={cl.id} value={cl.id}>
                        {cl.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={personalLevelFilter}
                  onValueChange={setPersonalLevelFilter}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Personal Level" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Personal Levels</SelectItem>
                    {LEVELS.map((l) => (
                      <SelectItem key={l} value={l}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    {STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name..."
                    className="h-9 pl-8 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={selectAllFiltered}
                    disabled={filteredPeople.length === 0}
                    className="h-7 text-xs"
                  >
                    Select All Filtered ({filteredPeople.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={clearSelection}
                    disabled={selectedIds.size === 0}
                    className="h-7 text-xs"
                  >
                    Clear Selection
                  </Button>
                </div>
                <span className="text-muted-foreground tabular-nums">
                  {selectedIds.size} selected · {filteredPeople.length} shown
                </span>
              </div>
            </CardHeader>

            <CardContent>
              {isLoading ? (
                <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading directory...
                </div>
              ) : filteredPeople.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  No people match the current filters.
                </div>
              ) : (
                <div className="max-h-[420px] divide-y divide-border overflow-y-auto rounded-lg border border-border">
                  {filteredPeople.slice(0, 300).map((person) => {
                    const checked = selectedIds.has(person.id);
                    return (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => togglePerson(person.id)}
                        className={cn(
                          "flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs transition-colors hover:bg-muted/40",
                          checked && "bg-primary/5"
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {checked ? (
                            <CheckSquare className="h-4 w-4 shrink-0 text-primary" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-muted-foreground" />
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold">
                              {person.full_name}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {person.level} ·{" "}
                              {person.cross_zone ?? "No Cross Zone"}
                            </p>
                          </div>
                        </div>
                        <Badge variant="outline" className="ml-2 shrink-0">
                          {person.status}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {subTab === "history" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Print History</CardTitle>
            <CardDescription className="text-xs">
              Recent bulk QR PDF generations in this browser (also logged to
              Audit Logs).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No QR PDFs generated yet.
              </p>
            ) : (
              <div className="divide-y divide-border rounded-lg border border-border">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold">
                        {item.filterSummary} ({item.count}{" "}
                        {item.count === 1 ? "ID" : "IDs"})
                      </p>
                      <p className="text-muted-foreground">
                        Layout: {item.layout.toUpperCase()} ·{" "}
                        {new Date(item.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <Badge variant="secondary" className="uppercase">
                      {item.layout}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
