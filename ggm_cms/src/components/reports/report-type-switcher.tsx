"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  REPORT_CATEGORIES,
  type ReportCategoryDef,
} from "@/lib/reports/categories";

interface ReportTypeSwitcherProps {
  currentCategory: ReportCategoryDef["id"];
  isAdmin?: boolean;
}

export function ReportTypeSwitcher({
  currentCategory,
  isAdmin = false,
}: ReportTypeSwitcherProps) {
  const router = useRouter();
  const visibleCategories = REPORT_CATEGORIES.filter(
    (c) => !c.adminOnly || isAdmin || c.id === currentCategory
  );

  return (
    <div className="lg:hidden">
      <Select
        value={currentCategory}
        onValueChange={(value) => {
          const target = visibleCategories.find((c) => c.id === value);
          if (target) {
            router.push(target.href);
          }
        }}
      >
        <SelectTrigger
          className="h-9 w-full sm:w-56 text-sm font-medium"
          aria-label="Report Type"
        >
          <SelectValue placeholder="Select Report Type" />
        </SelectTrigger>
        <SelectContent>
          {visibleCategories.map((category) => (
            <SelectItem key={category.id} value={category.id}>
              {category.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
