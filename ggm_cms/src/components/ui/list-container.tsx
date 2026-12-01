"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useListPreferences,
  type ListDisplayMode,
  type PageSizeOption,
} from "@/hooks/use-list-preferences";
import { cn } from "@/lib/utils";

const INFINITE_BATCH_SIZE = 10;

export function useListSlice<T>(items: T[], resetKey: string) {
  const { preferences, updatePreferences } = useListPreferences();
  const [pageState, setPageState] = React.useState<{
    key: string;
    page: number;
  }>({ key: resetKey, page: 1 });
  const [infiniteState, setInfiniteState] = React.useState<{
    key: string;
    count: number;
  }>({ key: resetKey, count: INFINITE_BATCH_SIZE });

  const currentPage = pageState.key === resetKey ? pageState.page : 1;
  const visibleLimit =
    infiniteState.key === resetKey ? infiniteState.count : INFINITE_BATCH_SIZE;

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / preferences.pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const visibleItems = React.useMemo(() => {
    if (preferences.mode === "infinite") {
      return items.slice(0, visibleLimit);
    }
    const start = (safePage - 1) * preferences.pageSize;
    return items.slice(start, start + preferences.pageSize);
  }, [items, preferences.mode, preferences.pageSize, safePage, visibleLimit]);

  const hasMore =
    preferences.mode === "infinite" && visibleItems.length < totalItems;

  const setPage = React.useCallback(
    (next: number) => {
      setPageState({
        key: resetKey,
        page: Math.max(1, Math.min(next, totalPages)),
      });
    },
    [resetKey, totalPages]
  );

  const loadMore = React.useCallback(() => {
    setInfiniteState((prev) => {
      const base = prev.key === resetKey ? prev.count : INFINITE_BATCH_SIZE;
      return {
        key: resetKey,
        count: Math.min(base + INFINITE_BATCH_SIZE, totalItems),
      };
    });
  }, [resetKey, totalItems]);

  const setPageSize = React.useCallback(
    (size: PageSizeOption) => {
      updatePreferences({ pageSize: size });
      setPageState({ key: resetKey, page: 1 });
    },
    [resetKey, updatePreferences]
  );

  return {
    mode: preferences.mode,
    pageSize: preferences.pageSize,
    currentPage: safePage,
    totalPages,
    totalItems,
    visibleItems,
    hasMore,
    setPage,
    setPageSize,
    loadMore,
  };
}

interface ListScrollViewportProps {
  mode: ListDisplayMode;
  hasMore: boolean;
  onLoadMore: () => void;
  children: React.ReactNode;
  className?: string;
}

export function ListScrollViewport({
  mode,
  hasMore,
  onLoadMore,
  children,
  className,
}: ListScrollViewportProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (mode !== "infinite" || !hasMore) return;
    const root = containerRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      { root, rootMargin: "80px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [mode, hasMore, onLoadMore]);

  if (mode !== "infinite") {
    return <>{children}</>;
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        "max-h-[560px] overflow-y-auto overscroll-contain rounded-xl",
        className
      )}
    >
      {children}
      {hasMore && (
        <div
          ref={sentinelRef}
          className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Loading more...</span>
        </div>
      )}
    </div>
  );
}

interface ListFooterControlsProps {
  mode: ListDisplayMode;
  pageSize: PageSizeOption;
  currentPage: number;
  totalPages: number;
  totalItems: number;
  visibleCount: number;
  hasMore: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
  onLoadMore: () => void;
}

export function ListFooterControls({
  mode,
  pageSize,
  currentPage,
  totalPages,
  totalItems,
  visibleCount,
  hasMore,
  onPageChange,
  onPageSizeChange,
  onLoadMore,
}: ListFooterControlsProps) {
  if (totalItems === 0) return null;

  if (mode === "infinite") {
    return (
      <div className="flex flex-col items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground sm:flex-row">
        <span>
          Showing <span className="font-semibold text-foreground">{visibleCount}</span>{" "}
          of <span className="font-semibold text-foreground">{totalItems}</span>{" "}
          records (10 per scroll)
        </span>
        {hasMore ? (
          <Button type="button" variant="outline" size="sm" onClick={onLoadMore}>
            Load 10 more
          </Button>
        ) : (
          <span>All records loaded</span>
        )}
      </div>
    );
  }

  const start = (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, totalItems);

  return (
    <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground sm:flex-row">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Showing{" "}
          <span className="font-semibold text-foreground">
            {start}–{end}
          </span>{" "}
          of <span className="font-semibold text-foreground">{totalItems}</span>
        </span>

        <div className="flex items-center gap-1.5">
          <span>Rows:</span>
          <Select
            value={String(pageSize)}
            onValueChange={(val) =>
              onPageSizeChange(Number(val) as PageSizeOption)
            }
          >
            <SelectTrigger className="h-8 w-[76px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="25">25</SelectItem>
              <SelectItem value="50">50</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Previous</span>
        </Button>

        <span className="px-2 font-medium text-foreground tabular-nums">
          Page {currentPage} of {totalPages}
        </span>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next page"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
