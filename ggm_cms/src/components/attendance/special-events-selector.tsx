"use client";

import * as React from "react";
import {
  Archive,
  Building2,
  Calendar,
  Globe,
  Layers,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  getEffectiveEventStatus,
  SPECIAL_EVENT_SCOPES,
  SPECIAL_EVENT_STATUSES,
  SPECIAL_EVENT_TYPES,
  type AttendanceEvent,
  type SpecialEventScope,
  type SpecialEventStatus,
} from "@/types/attendance";

interface SpecialEventsSelectorProps {
  events: AttendanceEvent[];
  canCreate: boolean;
  onSelect: (ev: AttendanceEvent) => void;
  onOpenCreate: () => void;
  formatLongDate: (date: string) => string;
}

const SCOPE_SECTIONS: Array<{
  scope: SpecialEventScope;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { scope: "Church-wide", label: "Church-wide", icon: Globe },
  { scope: "Church", label: "Church Events", icon: Building2 },
  { scope: "Cross Zone", label: "Cross Zone Events", icon: MapPin },
  { scope: "Church Level", label: "Church Level Events", icon: Layers },
];

function statusBadgeClass(status: SpecialEventStatus): string {
  if (status === "Open") {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (status === "Closed") {
    return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
  }
  return "border-border bg-muted text-muted-foreground";
}

export function SpecialEventsSelector({
  events,
  canCreate,
  onSelect,
  onOpenCreate,
  formatLongDate,
}: SpecialEventsSelectorProps) {
  const [search, setSearch] = React.useState("");
  const [scopeFilter, setScopeFilter] = React.useState<string>("all");
  const [typeFilter, setTypeFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [dateFilter, setDateFilter] = React.useState<string>("");

  const availableTypes = React.useMemo(() => {
    const set = new Set<string>(
      SPECIAL_EVENT_TYPES.filter((t) => t !== "Other")
    );
    for (const ev of events) {
      if (ev.special_event_type?.trim()) {
        set.add(ev.special_event_type.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [events]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    scopeFilter !== "all" ||
    typeFilter !== "all" ||
    statusFilter !== "all" ||
    dateFilter.length > 0;

  function resetFilters() {
    setSearch("");
    setScopeFilter("all");
    setTypeFilter("all");
    setStatusFilter("all");
    setDateFilter("");
  }

  const filteredEvents = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      const effectiveStatus = getEffectiveEventStatus(ev);

      if (scopeFilter !== "all" && ev.event_scope !== scopeFilter) {
        return false;
      }
      if (
        typeFilter !== "all" &&
        (ev.special_event_type ?? "") !== typeFilter
      ) {
        return false;
      }
      if (statusFilter !== "all" && effectiveStatus !== statusFilter) {
        return false;
      }
      if (dateFilter && ev.event_date !== dateFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          ev.title,
          ev.special_event_type ?? "",
          ev.event_scope ?? "",
          ev.event_owner ?? "",
          ev.event_date,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [events, search, scopeFilter, typeFilter, statusFilter, dateFilter]);

  const groupedSections = React.useMemo(() => {
    const byScope = new Map<SpecialEventScope | "Unscoped", AttendanceEvent[]>();
    for (const sec of SCOPE_SECTIONS) {
      byScope.set(sec.scope, []);
    }
    byScope.set("Unscoped", []);

    for (const ev of filteredEvents) {
      if (ev.event_scope && byScope.has(ev.event_scope)) {
        byScope.get(ev.event_scope)!.push(ev);
      } else {
        byScope.get("Unscoped")!.push(ev);
      }
    }

    const sections: Array<{
      key: string;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      items: AttendanceEvent[];
    }> = [];

    for (const sec of SCOPE_SECTIONS) {
      const items = byScope.get(sec.scope) ?? [];
      if (items.length > 0) {
        sections.push({
          key: sec.scope,
          label: sec.label,
          icon: sec.icon,
          items,
        });
      }
    }

    const unscoped = byScope.get("Unscoped") ?? [];
    if (unscoped.length > 0) {
      sections.push({
        key: "Unscoped",
        label: "Other Special Events",
        icon: Users,
        items: unscoped,
      });
    }

    return sections;
  }, [filteredEvents]);

  return (
    <div className="space-y-3">
      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search events by name, owner, or type..."
          className="pl-9 pr-8"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Filters Grid */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Select value={scopeFilter} onValueChange={setScopeFilter}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Scope" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Scopes</SelectItem>
            {SPECIAL_EVENT_SCOPES.map((scope) => (
              <SelectItem key={scope} value={scope}>
                {scope}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Event Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {availableTypes.map((type) => (
              <SelectItem key={type} value={type}>
                {type}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {SPECIAL_EVENT_STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {status}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="relative flex items-center">
          <Input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-8 pr-7 text-xs"
            aria-label="Filter by date"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter("")}
              className="absolute right-2 cursor-pointer text-muted-foreground hover:text-foreground"
              aria-label="Clear date filter"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Count & Reset Bar */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Showing {filteredEvents.length} of {events.length} special{" "}
          {events.length === 1 ? "event" : "events"}
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            Reset filters
          </button>
        )}
      </div>

      {/* Grouped Event List */}
      {groupedSections.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border py-8 text-center">
          <p className="text-xs text-muted-foreground">
            {events.length === 0
              ? "No special events created yet."
              : "No special events match your current search or filters."}
          </p>
        </div>
      ) : (
        <div className="max-h-80 space-y-4 overflow-y-auto pr-1">
          {groupedSections.map((section) => {
            const Icon = section.icon;
            return (
              <div key={section.key} className="space-y-1.5">
                <div className="sticky top-0 z-10 flex items-center justify-between bg-card/95 py-1 backdrop-blur-xs">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <Icon className="h-3.5 w-3.5 text-primary" />
                    {section.label}
                  </span>
                  <Badge variant="outline" className="text-[10px] tabular-nums">
                    {section.items.length}
                  </Badge>
                </div>

                <div className="space-y-1.5">
                  {section.items.map((ev) => {
                    const effectiveStatus = getEffectiveEventStatus(ev);
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onSelect(ev)}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-accent/40"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-semibold">
                              {ev.title}
                            </p>
                            {ev.special_event_type && (
                              <Badge
                                variant="secondary"
                                className="text-[10px] font-medium"
                              >
                                {ev.special_event_type}
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
                            {ev.event_owner && (
                              <span className="font-medium text-foreground/80">
                                {ev.event_owner}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {formatLongDate(ev.event_date)}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] font-semibold",
                              statusBadgeClass(effectiveStatus)
                            )}
                          >
                            {effectiveStatus === "Archived" && (
                              <Archive className="mr-1 h-2.5 w-2.5" />
                            )}
                            {effectiveStatus}
                          </Badge>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {canCreate && (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={onOpenCreate}
        >
          <Plus className="h-4 w-4" />
          Create Special Event
        </Button>
      )}
    </div>
  );
}
