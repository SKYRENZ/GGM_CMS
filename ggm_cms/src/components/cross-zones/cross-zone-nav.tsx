"use client";

import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { CROSS_ZONES, type CrossZone } from "@/types/people";

interface CrossZoneNavProps {
  selectedZone: CrossZone;
  onSelectZone: (zone: CrossZone) => void;
  counts: Record<CrossZone, number>;
}

export function CrossZoneNav({
  selectedZone,
  onSelectZone,
  counts,
}: CrossZoneNavProps) {
  return (
    <>
      {/* Mobile / Tablet horizontal scrollable menu */}
      <div className="lg:hidden">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <MapPin className="h-3.5 w-3.5" />
          <span>Cross Zones</span>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-2">
          {CROSS_ZONES.map((zone) => {
            const isActive = zone === selectedZone;
            const count = counts[zone] ?? 0;

            return (
              <button
                key={zone}
                type="button"
                onClick={() => onSelectZone(zone)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer",
                  isActive
                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                    : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                )}
              >
                <span>{zone}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px] leading-none",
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
      </div>

      {/* Desktop Left Panel Navigation Menu */}
      <aside className="hidden w-52 shrink-0 lg:block">
        <div className="sticky top-4 rounded-xl border border-border bg-card p-2 shadow-xs">
          <div className="mb-1.5 flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <MapPin className="h-3 w-3" />
            <span>Cross Zones</span>
          </div>
          <nav className="space-y-0.5" aria-label="Cross Zones Navigation">
            {CROSS_ZONES.map((zone) => {
              const isActive = zone === selectedZone;
              const count = counts[zone] ?? 0;

              return (
                <button
                  key={zone}
                  type="button"
                  onClick={() => onSelectZone(zone)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer sm:text-sm",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-foreground/80 hover:bg-accent hover:text-accent-foreground"
                  )}
                >
                  <span className="truncate">{zone}</span>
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
          </nav>
        </div>
      </aside>
    </>
  );
}
