"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface MainChurchBadgeProps {
  className?: string;
}

export function MainChurchBadge({ className }: MainChurchBadgeProps) {
  return (
    <Badge
      variant="outline"
      title="Main Church"
      className={cn(
        "h-4 shrink-0 rounded-full border-amber-500/45 bg-amber-500/15 px-1.5 py-0 text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:border-amber-400/45 dark:bg-amber-400/15 dark:text-amber-300",
        className
      )}
    >
      MAIN
    </Badge>
  );
}
