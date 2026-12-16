"use client";

import * as React from "react";
import {
  ArrowRight,
  Building2,
  Check,
  ChevronRight,
  Loader2,
  MapPin,
  Search,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { managePersonProgressAction } from "@/app/(dashboard)/cross-zones/actions";
import { useTutorial } from "@/components/tutorials/tutorial-provider";
import { emitTutorialAction } from "@/lib/tutorials/tutorial-registry";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CROSS_ZONES,
  LEVELS,
  STATUSES,
  type CrossZone,
  type Level,
  type Person,
  type PersonStatus,
  type SatelliteChurchWithZones,
} from "@/types/people";

interface ManageProgressModalProps {
  person: Person | null;
  churches?: SatelliteChurchWithZones[];
  crossZones?: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function ManageProgressModal({
  person,
  churches,
  crossZones,
  open,
  onOpenChange,
  onSuccess,
}: ManageProgressModalProps) {
  const { isSandboxMode, updateSandboxPerson } = useTutorial();

  const [status, setStatus] = React.useState<PersonStatus>(
    person?.status ?? "Community"
  );
  const [level, setLevel] = React.useState<Level>(person?.level ?? "Youth");
  const [crossZone, setCrossZone] = React.useState<CrossZone>(
    person?.cross_zone ?? CROSS_ZONES[0]
  );
  const [zoneSearch, setZoneSearch] = React.useState("");
  const [expandedChurchId, setExpandedChurchId] = React.useState<string | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const personCrossZone = person?.cross_zone ?? null;

  const churchGroups = React.useMemo(() => {
    if (churches && churches.length > 0) {
      return churches.map((c) => ({
        id: c.id,
        name: c.name,
        zones: c.cross_zones.map((z) => z.name),
      }));
    }
    const fallbackZones =
      crossZones && crossZones.length > 0 ? crossZones : [...CROSS_ZONES];
    return [
      {
        id: "all-zones",
        name: "Cross Zones",
        zones:
          personCrossZone && !fallbackZones.includes(personCrossZone)
            ? [personCrossZone, ...fallbackZones]
            : fallbackZones,
      },
    ];
  }, [churches, crossZones, personCrossZone]);

  const churchByZoneName = React.useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const group of churchGroups) {
      for (const z of group.zones) {
        map.set(z, { id: group.id, name: group.name });
      }
    }
    return map;
  }, [churchGroups]);

  const currentChurchName = personCrossZone
    ? churchByZoneName.get(personCrossZone)?.name ?? null
    : null;
  const selectedChurchName = crossZone
    ? churchByZoneName.get(crossZone)?.name ?? null
    : null;
  const isTransferSelected = Boolean(
    crossZone && personCrossZone && crossZone !== personCrossZone
  );

  const filteredChurchGroups = React.useMemo(() => {
    const q = zoneSearch.trim().toLowerCase();
    if (!q) return churchGroups;

    return churchGroups
      .map((group) => {
        const churchMatches = group.name.toLowerCase().includes(q);
        const matchingZones = group.zones.filter((z) =>
          z.toLowerCase().includes(q)
        );
        if (churchMatches) {
          return group;
        }
        if (matchingZones.length > 0) {
          return { ...group, zones: matchingZones };
        }
        return null;
      })
      .filter(
        (g): g is { id: string; name: string; zones: string[] } => g !== null
      );
  }, [churchGroups, zoneSearch]);

  if (!person) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!person) return;

    if (isSandboxMode) {
      updateSandboxPerson(person.id, {
        status,
        engagement_stage: status,
        level,
        cross_zone: crossZone,
      });
      emitTutorialAction("cz:progress_saved");
      toast.success(
        `Tutorial Sandbox: Updated progress for ${person.full_name} (no account created).`
      );
      onOpenChange(false);
      onSuccess?.();
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await managePersonProgressAction({
        personId: person.id,
        status,
        level,
        cross_zone: crossZone,
      });
      if (!res.success) {
        toast.error(res.error ?? "Failed to update progress.");
        return;
      }
      toast.success(`Updated progress for ${person.full_name}.`);
      emitTutorialAction("cz:progress_saved");
      onOpenChange(false);
      onSuccess?.();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            Manage Progress
          </DialogTitle>
          <DialogDescription>
            Update spiritual journey, personal life stage, or Cross Zone
            assignment for{" "}
            <span className="font-semibold text-foreground">
              {person.full_name}
            </span>
            . This updates People records only and does not create a system
            account.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
            <Badge variant="outline">{person.status}</Badge>
            <Badge variant="secondary">{person.level}</Badge>
            <span className="text-muted-foreground">
              {currentChurchName && person.cross_zone
                ? `${currentChurchName} → ${person.cross_zone}`
                : person.cross_zone ?? "No Cross Zone"}
            </span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mp-journey">Journey Progress</Label>
            <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <span>Community</span>
              <ArrowRight className="h-3 w-3" />
              <span>Person of Peace</span>
              <ArrowRight className="h-3 w-3" />
              <span>Member</span>
            </p>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as PersonStatus)}
            >
              <SelectTrigger id="mp-journey">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mp-level">Personal Level Progress</Label>
            <p className="text-[11px] text-muted-foreground">
              Kids → Bridging → Youth → Singles → Adult &amp; Young Adult
            </p>
            <Select
              value={level}
              onValueChange={(v) => setLevel(v as Level)}
            >
              <SelectTrigger id="mp-level">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEVELS.map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="mp-zone-search">Cross Zone Transfer</Label>
              {isTransferSelected && personCrossZone && (
                <button
                  type="button"
                  onClick={() => setCrossZone(personCrossZone)}
                  className="text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  Reset transfer
                </button>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Select a destination church and Cross Zone.
            </p>

            {/* Current Assignment & Selected Destination Summary */}
            <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Current Assignment:</span>
                <span className="font-medium text-foreground">
                  {currentChurchName && person.cross_zone
                    ? `${currentChurchName} → ${person.cross_zone}`
                    : person.cross_zone ?? "Unassigned"}
                </span>
              </div>
              {isTransferSelected && (
                <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-1.5">
                  <span className="text-primary font-medium">
                    Selected Destination:
                  </span>
                  <span className="font-semibold text-primary">
                    {selectedChurchName
                      ? `${selectedChurchName} → ${crossZone}`
                      : crossZone}
                  </span>
                </div>
              )}
            </div>

            {/* Optional Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="mp-zone-search"
                value={zoneSearch}
                onChange={(e) => setZoneSearch(e.target.value)}
                placeholder="Search Satellite Church or Cross Zone..."
                className="h-8 pl-8 pr-8 text-xs"
              />
              {zoneSearch && (
                <button
                  type="button"
                  onClick={() => setZoneSearch("")}
                  aria-label="Clear destination search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Collapsible Satellite Church -> Cross Zone Selector */}
            <div className="max-h-52 overflow-y-auto rounded-lg border border-border bg-background/60 divide-y divide-border/70">
              {filteredChurchGroups.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                  No Satellite Churches or Cross Zones match &ldquo;{zoneSearch}&rdquo;.
                </div>
              ) : (
                filteredChurchGroups.map((group) => {
                  const isSearching = zoneSearch.trim().length > 0;
                  const isExpanded =
                    isSearching || expandedChurchId === group.id;
                  const containsCurrent = Boolean(
                    personCrossZone && group.zones.includes(personCrossZone)
                  );
                  const containsSelected = Boolean(
                    isTransferSelected && group.zones.includes(crossZone)
                  );

                  return (
                    <div key={group.id} className="bg-card/40">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedChurchId((prev) =>
                            prev === group.id ? null : group.id
                          )
                        }
                        aria-expanded={isExpanded}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium transition-colors hover:bg-muted/60 cursor-pointer",
                          containsSelected && "bg-primary/5 text-primary"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <ChevronRight
                            className={cn(
                              "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200",
                              isExpanded && "rotate-90 text-foreground"
                            )}
                          />
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate">{group.name}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {containsCurrent && (
                            <Badge
                              variant="outline"
                              className="h-4 px-1.5 text-[10px] font-normal"
                            >
                              Current
                            </Badge>
                          )}
                          <Badge
                            variant="secondary"
                            className="h-4 px-1.5 text-[10px] tabular-nums"
                          >
                            {group.zones.length}
                          </Badge>
                        </span>
                      </button>

                      {isExpanded && (
                        <div className="border-t border-border/50 bg-muted/20 px-2 py-1.5 space-y-1">
                          {group.zones.length === 0 ? (
                            <p className="px-2 py-1 text-[11px] text-muted-foreground">
                              No Cross Zones in this church.
                            </p>
                          ) : (
                            group.zones.map((z) => {
                              const isCurrentZone = z === personCrossZone;
                              const isSelectedZone =
                                z === crossZone && !isCurrentZone;

                              return (
                                <button
                                  key={z}
                                  type="button"
                                  disabled={isCurrentZone}
                                  onClick={() => setCrossZone(z as CrossZone)}
                                  className={cn(
                                    "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors",
                                    isCurrentZone
                                      ? "cursor-not-allowed bg-muted/50 text-muted-foreground opacity-75"
                                      : isSelectedZone
                                        ? "cursor-pointer bg-primary/15 font-semibold text-primary ring-1 ring-primary/40"
                                        : "cursor-pointer text-foreground hover:bg-muted/70"
                                  )}
                                >
                                  <span className="flex min-w-0 items-center gap-2">
                                    <MapPin className="h-3 w-3 shrink-0 opacity-70" />
                                    <span className="truncate">{z}</span>
                                  </span>
                                  {isCurrentZone ? (
                                    <span className="shrink-0 text-[10px] font-medium text-muted-foreground">
                                      Current
                                    </span>
                                  ) : isSelectedZone ? (
                                    <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                                  ) : null}
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              )}
              Save Progress
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
