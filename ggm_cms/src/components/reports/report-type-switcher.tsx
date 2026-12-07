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
}

export function ReportTypeSwitcher({
  currentCategory,
}: ReportTypeSwitcherProps) {
  const router = useRouter();

  return (
    <div className="lg:hidden">
      <Select
        value={currentCategory}
        onValueChange={(value) => {
          const target = REPORT_CATEGORIES.find((c) => c.id === value);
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
          {REPORT_CATEGORIES.map((category) => (
            <SelectItem key={category.id} value={category.id}>
              {category.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
