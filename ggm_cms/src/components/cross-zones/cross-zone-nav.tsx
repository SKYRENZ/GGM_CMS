"use client";

import { Building2, MapPin, Settings2 } from "lucide-react";
import { MainChurchBadge } from "@/components/churches/main-church-badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CrossZone, SatelliteChurchWithZones } from "@/types/people";

interface CrossZoneNavProps {
  churches: SatelliteChurchWithZones[];
  selectedZone: CrossZone;
  onSelectZone: (zone: CrossZone) => void;
  counts: Record<CrossZone, number>;
  canManageChurches?: boolean;
  onOpenChurchManagement?: () => void;
}

export function CrossZoneNav({
  churches,
  selectedZone,
  onSelectZone,
  counts,
  canManageChurches = false,
  onOpenChurchManagement,
}: CrossZoneNavProps) {
  return (
    <>
      {/* Mobile / Tablet grouped horizontal scrollable menu */}
      <div className="space-y-2 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <MapPin className="h-3.5 w-3.5" />
            <span>Churches &amp; Cross Zones</span>
          </div>
          {canManageChurches && onOpenChurchManagement && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs"
              onClick={onOpenChurchManagement}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Manage Churches
            </Button>
          )}
        </div>

        <div className="flex gap-3 overflow-x-auto pb-2">
          {churches.map((church) => (
            <div
              key={church.id}
              className="flex shrink-0 flex-col gap-1.5 rounded-xl border border-border bg-card/60 p-2"
            >
              <div className="flex items-center gap-1 px-1 text-[11px] font-semibold text-muted-foreground">
                <Building2 className="h-3 w-3 shrink-0" />
                <span className="whitespace-nowrap">{church.name}</span>
                {church.is_main && <MainChurchBadge />}
              </div>
              {church.cross_zones.length === 0 ? (
                <span className="px-2 py-1 text-xs italic text-muted-foreground">
                  No zones yet
                </span>
              ) : (
                <div className="flex gap-1.5">
                  {church.cross_zones.map((zone) => {
                    const isActive = zone.name === selectedZone;
                    const count = counts[zone.name] ?? 0;

                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => onSelectZone(zone.name)}
                        className={cn(
                          "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                          isActive
                            ? "border-primary bg-primary text-primary-foreground shadow-xs"
                            : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                        )}
                      >
                        <span>{zone.name}</span>
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[10px] leading-none",
                            isActive
                              ? "bg-primary-foreground/20 text-primary-foreground"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Desktop Left Panel Navigation Menu (Grouped by Satellite Church) */}
      <aside className="hidden w-56 shrink-0 lg:block">
        <div className="sticky top-4 space-y-3 rounded-xl border border-border bg-card p-2.5 shadow-xs">
          <div className="flex items-center justify-between gap-1 px-1.5 py-0.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Building2 className="h-3 w-3" />
              <span>Churches</span>
            </div>
            {canManageChurches && onOpenChurchManagement && (
              <button
                type="button"
                onClick={onOpenChurchManagement}
                title="Manage Churches & Cross Zones"
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/10"
              >
                <Settings2 className="h-3 w-3" />
                Manage
              </button>
            )}
          </div>

          <nav
            className="max-h-[calc(100dvh-10rem)] space-y-3 overflow-y-auto pr-0.5"
            aria-label="Satellite Churches and Cross Zones Navigation"
          >
            {churches.map((church) => (
              <div key={church.id} className="space-y-1">
                <div className="flex items-center justify-between gap-1 px-2 py-0.5">
                  <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {church.name}
                  </span>
                  {church.is_main && <MainChurchBadge />}
                </div>

                {church.cross_zones.length === 0 ? (
                  <p className="px-2.5 py-1 text-xs italic text-muted-foreground/80">
                    Future Cross Zones
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {church.cross_zones.map((zone) => {
                      const isActive = zone.name === selectedZone;
                      const count = counts[zone.name] ?? 0;

                      return (
                        <button
                          key={zone.id}
                          type="button"
                          onClick={() => onSelectZone(zone.name)}
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors sm:text-sm",
                            isActive
                              ? "bg-primary text-primary-foreground shadow-xs"
                              : "text-foreground/80 hover:bg-accent hover:text-accent-foreground"
                          )}
                        >
                          <span className="truncate">{zone.name}</span>
                          <span
                            className={cn(
                              "ml-2 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
                              isActive
                                ? "bg-primary-foreground/20 text-primary-foreground"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </nav>
        </div>
      </aside>
    </>
  );
}
