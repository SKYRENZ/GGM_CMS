"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Car, Package } from "lucide-react";
import { cn } from "@/lib/utils";

const UTILITIES_TABS = [
  {
    label: "Inventory",
    href: "/utilities/inventory",
    icon: Package,
  },
  {
    label: "Car Scheduling",
    href: "/utilities/car-scheduling",
    icon: Car,
  },
] as const;

export function UtilitiesSubnav() {
  const pathname = usePathname();

  return (
    <div className="flex items-center gap-1.5 rounded-xl border border-border/60 bg-card/70 p-1 lg:hidden">
      {UTILITIES_TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = pathname?.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
              isActive
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
