"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { MainChurchBadge } from "@/components/churches/main-church-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface CalendarMultiSelectOption {
  id: string;
  label: string;
  sublabel?: string;
  badge?: string;
}

interface CalendarMultiSelectProps {
  id?: string;
  label: string;
  placeholder: string;
  options: CalendarMultiSelectOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  allowSelectAll?: boolean;
  emptyMessage?: string;
}

interface DropdownPosition {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  listMaxHeight: number;
}

function subscribeMobileQuery(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(max-width: 1023px), (pointer: coarse)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getMobileSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 1023px), (pointer: coarse)").matches;
}

export function CalendarMultiSelect({
  id,
  label,
  placeholder,
  options,
  selectedIds,
  onChange,
  disabled = false,
  allowSelectAll = true,
  emptyMessage = "No matching options found.",
}: CalendarMultiSelectProps) {
  const isMobile = React.useSyncExternalStore(
    subscribeMobileQuery,
    getMobileSnapshot,
    () => false
  );
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [draftIds, setDraftIds] = React.useState<string[]>(selectedIds);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [dropdownPos, setDropdownPos] = React.useState<DropdownPosition | null>(
    null
  );

  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const portalRef = React.useRef<HTMLDivElement>(null);
  const optionRefs = React.useRef<Array<HTMLLabelElement | null>>([]);

  const updatePosition = React.useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === "undefined") return;
    const rect = trigger.getBoundingClientRect();
    const headerReserve = 90; // Search input + Select All/Clear row
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;
    const availableSpace = openUpward ? spaceAbove : spaceBelow;
    const listMaxHeight = Math.max(
      180,
      Math.min(280, availableSpace - headerReserve)
    );

    const unclampedTop = openUpward ? undefined : rect.bottom + 4;
    const unclampedBottom = openUpward ? window.innerHeight - rect.top + 4 : undefined;

    setDropdownPos({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)),
      width: Math.min(rect.width, window.innerWidth - 16),
      top: unclampedTop !== undefined ? Math.min(unclampedTop, window.innerHeight - 280) : undefined,
      bottom: unclampedBottom,
      listMaxHeight,
    });
  }, []);

  React.useEffect(() => {
    if (!open || isMobile) return;
    updatePosition();
    const handleReposition = () => updatePosition();
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open, isMobile, updatePosition]);

  React.useEffect(() => {
    if (!open || isMobile) return;
    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        portalRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open, isMobile]);

  const filteredOptions = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
    );
  }, [options, search]);

  const selectedLabels = React.useMemo(() => {
    const map = new Map(options.map((o) => [o.id, o.label]));
    return selectedIds
      .map((sid) => map.get(sid))
      .filter((lbl): lbl is string => Boolean(lbl));
  }, [options, selectedIds]);

  const activeIds = isMobile ? draftIds : selectedIds;

  function toggleId(targetId: string) {
    if (isMobile) {
      setDraftIds((prev) =>
        prev.includes(targetId)
          ? prev.filter((item) => item !== targetId)
          : [...prev, targetId]
      );
    } else {
      const next = selectedIds.includes(targetId)
        ? selectedIds.filter((item) => item !== targetId)
        : [...selectedIds, targetId];
      onChange(next);
    }
  }

  function handleSelectAll() {
    const allIds = options.map((o) => o.id);
    if (isMobile) {
      setDraftIds(allIds);
    } else {
      onChange(allIds);
    }
  }

  function handleClear() {
    if (isMobile) {
      setDraftIds([]);
    } else {
      onChange([]);
    }
  }

  function handleListKeyDown(e: React.KeyboardEvent) {
    if (filteredOptions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = (activeIndex + 1) % filteredOptions.length;
      setActiveIndex(next);
      optionRefs.current[next]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const next =
        activeIndex <= 0 ? filteredOptions.length - 1 : activeIndex - 1;
      setActiveIndex(next);
      optionRefs.current[next]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      const opt = filteredOptions[activeIndex];
      if (opt) toggleId(opt.id);
    }
  }

  const summaryText = React.useMemo(() => {
    if (selectedLabels.length === 0) return placeholder;
    if (selectedLabels.length <= 2) return selectedLabels.join(", ");
    return `${selectedLabels[0]}, ${selectedLabels[1]} +${selectedLabels.length - 2} more`;
  }, [selectedLabels, placeholder]);

  const checklistBody = (
    <>
      <div className="border-b border-border/70 p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setActiveIndex(-1);
            }}
            onKeyDown={handleListKeyDown}
            placeholder={`Search ${label.toLowerCase()}...`}
            className="h-8 pl-8 text-xs"
            autoFocus={!isMobile}
          />
        </div>
        {(allowSelectAll || activeIds.length > 0) && (
          <div className="mt-2 flex items-center justify-between gap-2 px-0.5 text-[11px]">
            <span className="text-muted-foreground">
              {activeIds.length} of {options.length} selected
            </span>
            <div className="flex items-center gap-2">
              {allowSelectAll && options.length > 1 && (
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="font-medium text-primary hover:underline cursor-pointer"
                >
                  Select All
                </button>
              )}
              {activeIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="font-medium text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div
        role="listbox"
        aria-multiselectable="true"
        onWheel={(e) => e.stopPropagation()}
        style={
          !isMobile && dropdownPos
            ? { maxHeight: `${dropdownPos.listMaxHeight}px` }
            : undefined
        }
        className={cn(
          "overflow-y-auto overscroll-contain p-1.5",
          isMobile && "max-h-[48dvh]"
        )}
      >
        {filteredOptions.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">
            {emptyMessage}
          </p>
        ) : (
          filteredOptions.map((opt, idx) => {
            const checked = activeIds.includes(opt.id);
            const isHighlighted = idx === activeIndex;
            return (
              <label
                key={opt.id}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 transition-colors",
                  isMobile ? "py-2.5" : "py-1.5",
                  checked
                    ? "bg-primary/10 text-foreground"
                    : isHighlighted
                      ? "bg-accent/70 text-foreground"
                      : "hover:bg-accent/60 text-foreground"
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleId(opt.id)}
                  className="sr-only"
                />
                <span
                  className={cn(
                    "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                    checked
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background"
                  )}
                >
                  {checked && <Check className="h-3 w-3" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-xs font-medium">
                    <span className="truncate">{opt.label}</span>
                    {opt.badge === "MAIN" && <MainChurchBadge />}
                  </span>
                  {opt.sublabel && (
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {opt.sublabel}
                    </span>
                  )}
                </span>
              </label>
            );
          })
        )}
      </div>
    </>
  );

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) {
              setDraftIds(selectedIds);
              setSearch("");
              setActiveIndex(-1);
              updatePosition();
            }
            return next;
          });
        }}
        className={cn(
          "flex min-h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-left text-sm shadow-xs transition-colors",
          "hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          disabled && "cursor-not-allowed opacity-50"
        )}
      >
        <span
          className={cn(
            "truncate text-xs sm:text-sm",
            selectedLabels.length === 0
              ? "text-muted-foreground"
              : "text-foreground"
          )}
        >
          {summaryText}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {selectedLabels.length > 0 && (
            <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
              {selectedLabels.length}
            </span>
          )}
          <ChevronDown
            className={cn(
              "h-4 w-4 text-muted-foreground transition-transform",
              open && "rotate-180"
            )}
          />
        </span>
      </button>

      {selectedLabels.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {selectedLabels.map((lbl, idx) => {
            const targetId = selectedIds[idx];
            return (
              <span
                key={targetId ?? lbl}
                className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-foreground"
              >
                <span className="max-w-[160px] truncate">{lbl}</span>
                {!disabled && targetId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChange(selectedIds.filter((x) => x !== targetId));
                    }}
                    className="rounded-sm text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label={`Remove ${lbl}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}

      {open &&
        !isMobile &&
        dropdownPos &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={portalRef}
            data-multi-select-portal="true"
            style={{
              position: "fixed",
              left: `${dropdownPos.left}px`,
              width: `${dropdownPos.width}px`,
              top:
                dropdownPos.top !== undefined
                  ? `${dropdownPos.top}px`
                  : undefined,
              bottom:
                dropdownPos.bottom !== undefined
                  ? `${dropdownPos.bottom}px`
                  : undefined,
              zIndex: 80,
              pointerEvents: "auto",
            }}
            className="rounded-lg border border-border bg-popover text-popover-foreground shadow-xl"
          >
            {checklistBody}
          </div>,
          document.body
        )}

      {open &&
        isMobile &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            data-multi-select-portal="true"
            className="fixed inset-0 z-[110] flex items-end bg-black/60 backdrop-blur-[1px] pointer-events-auto"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full rounded-t-2xl border-t border-border bg-card shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {label}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Select one or more options
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {checklistBody}

              <div className="sticky bottom-0 flex items-center gap-2 border-t border-border/70 bg-card px-4 py-3">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="flex-1"
                  onClick={() => {
                    onChange(draftIds);
                    setOpen(false);
                  }}
                >
                  Apply ({draftIds.length})
                </Button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
