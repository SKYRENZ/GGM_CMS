"use client";

import * as React from "react";
import { RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CALENDAR_COLOR_IDS,
  CALENDAR_COLOR_PALETTE,
  hexToRgbTuple,
  isValidHexColor,
  normalizeHexColor,
  resolveColorValueToHex,
  type CalendarColorValue,
} from "@/lib/calendar/colors";
import { cn } from "@/lib/utils";

interface CalendarColorPickerProps {
  value: CalendarColorValue;
  defaultValue?: CalendarColorValue;
  onChange: (next: CalendarColorValue) => void;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return [h, s, v];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const vn = Math.max(0, Math.min(100, v)) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = vn - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) {
    r1 = c;
    g1 = x;
  } else if (h < 120) {
    r1 = x;
    g1 = c;
  } else if (h < 180) {
    g1 = c;
    b1 = x;
  } else if (h < 240) {
    g1 = x;
    b1 = c;
  } else if (h < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }
  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

function rgbToHex(r: number, g: number, b: number): `#${string}` {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function subscribeMobileQuery(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getMobileSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 767px)").matches;
}

export function CalendarColorPicker({
  value,
  defaultValue,
  onChange,
}: CalendarColorPickerProps) {
  const isMobile = React.useSyncExternalStore(
    subscribeMobileQuery,
    getMobileSnapshot,
    () => false
  );
  const [sheetOpen, setSheetOpen] = React.useState(false);

  const resolvedHex = resolveColorValueToHex(value);
  const [r, g, b] = hexToRgbTuple(resolvedHex);
  const [h, s, v] = rgbToHsv(r, g, b);

  const [hexFocused, setHexFocused] = React.useState(false);
  const [hexDraft, setHexDraft] = React.useState(resolvedHex);

  const svAreaRef = React.useRef<HTMLDivElement>(null);

  const updateFromHsv = React.useCallback(
    (nextH: number, nextS: number, nextV: number) => {
      const [nr, ng, nb] = hsvToRgb(nextH, nextS, nextV);
      onChange(rgbToHex(nr, ng, nb));
    },
    [onChange]
  );

  const handleSvPointer = React.useCallback(
    (clientX: number, clientY: number) => {
      const rect = svAreaRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const sx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const vy = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      updateFromHsv(h, sx * 100, (1 - vy) * 100);
    },
    [h, updateFromHsv]
  );

  const startSvDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    handleSvPointer(e.clientX, e.clientY);
  };

  const moveSvDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons === 0 && e.pointerType === "mouse") return;
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    handleSvPointer(e.clientX, e.clientY);
  };

  function handleHexInputChange(raw: string) {
    setHexDraft(raw);
    const prefixed = raw.startsWith("#") ? raw : `#${raw}`;
    if (isValidHexColor(prefixed)) {
      onChange(normalizeHexColor(prefixed));
    }
  }

  function handleRgbInputChange(channel: 0 | 1 | 2, raw: string) {
    const num = Math.max(0, Math.min(255, Number(raw) || 0));
    const next: [number, number, number] = [r, g, b];
    next[channel] = num;
    onChange(rgbToHex(next[0], next[1], next[2]));
  }

  const pickerBody = (
    <div className="space-y-3">
      {/* 2D Saturation / Brightness Spectrum */}
      <div
        ref={svAreaRef}
        onPointerDown={startSvDrag}
        onPointerMove={moveSvDrag}
        className="relative h-36 w-full cursor-crosshair touch-none overflow-hidden rounded-lg border border-border"
        style={{ backgroundColor: `hsl(${h}, 100%, 50%)` }}
      >
        <div
          className="absolute inset-0"
          style={{
            background: "linear-gradient(to right, #ffffff, transparent)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background: "linear-gradient(to top, #000000, transparent)",
          }}
        />
        <span
          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
          style={{
            left: `${s}%`,
            top: `${100 - v}%`,
            backgroundColor: resolvedHex,
          }}
        />
      </div>

      {/* Hue Slider */}
      <div className="flex items-center gap-2.5">
        <span
          className="h-6 w-6 shrink-0 rounded-md border border-border shadow-xs"
          style={{ backgroundColor: resolvedHex }}
          title={resolvedHex}
        />
        <input
          type="range"
          min={0}
          max={359}
          value={h}
          aria-label="Hue"
          onChange={(e) => updateFromHsv(Number(e.target.value), s, v)}
          className="h-3 w-full cursor-pointer appearance-none rounded-full border border-border/60"
          style={{
            background:
              "linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)",
          }}
        />
      </div>

      {/* HEX & RGB Inputs */}
      <div className="grid grid-cols-[1.35fr_1fr_1fr_1fr] gap-1.5">
        <div className="space-y-1">
          <Label className="text-[10px] text-muted-foreground">HEX</Label>
          <Input
            value={hexFocused ? hexDraft : resolvedHex}
            onFocus={() => {
              setHexDraft(resolvedHex);
              setHexFocused(true);
            }}
            onBlur={() => setHexFocused(false)}
            onChange={(e) => handleHexInputChange(e.target.value)}
            placeholder="#3B82F6"
            maxLength={7}
            className="h-8 px-2 font-mono text-xs uppercase"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[10px] text-muted-foreground">R</Label>
          <Input
            type="number"
            min={0}
            max={255}
            value={r}
            onChange={(e) => handleRgbInputChange(0, e.target.value)}
            className="h-8 px-2 font-mono text-xs"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[10px] text-muted-foreground">G</Label>
          <Input
            type="number"
            min={0}
            max={255}
            value={g}
            onChange={(e) => handleRgbInputChange(1, e.target.value)}
            className="h-8 px-2 font-mono text-xs"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[10px] text-muted-foreground">B</Label>
          <Input
            type="number"
            min={0}
            max={255}
            value={b}
            onChange={(e) => handleRgbInputChange(2, e.target.value)}
            className="h-8 px-2 font-mono text-xs"
          />
        </div>
      </div>

      {/* Preset Quick Swatches */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-[11px] text-muted-foreground">Presets</Label>
          {defaultValue && (
            <button
              type="button"
              onClick={() => onChange(defaultValue)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Level
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {CALENDAR_COLOR_IDS.map((cId) => {
            const style = CALENDAR_COLOR_PALETTE[cId];
            const active =
              value === cId ||
              resolvedHex.toUpperCase() === style.hex.toUpperCase();
            return (
              <button
                key={cId}
                type="button"
                title={style.label}
                onClick={() => onChange(cId)}
                className={cn(
                  "h-6 w-6 rounded-full border transition-transform hover:scale-110 cursor-pointer",
                  style.swatch,
                  active
                    ? "ring-2 ring-primary ring-offset-2 ring-offset-card border-white"
                    : "border-border/70"
                )}
              />
            );
          })}
        </div>
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="flex w-full items-center justify-between rounded-lg border border-input bg-background px-3 py-2 text-xs font-medium"
        >
          <span className="flex items-center gap-2">
            <span
              className="h-4 w-4 rounded-full border border-border"
              style={{ backgroundColor: resolvedHex }}
            />
            <span className="font-mono">{resolvedHex}</span>
          </span>
          <span className="text-primary">Change Color</span>
        </button>

        {sheetOpen && (
          <div
            className="fixed inset-0 z-[110] flex items-end bg-black/60 backdrop-blur-[1px]"
            onClick={() => setSheetOpen(false)}
          >
            <div
              className="w-full rounded-t-2xl border-t border-border bg-card p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold">Pick Legend Color</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setSheetOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              {pickerBody}
              <Button
                type="button"
                className="mt-4 w-full"
                onClick={() => setSheetOpen(false)}
              >
                Apply Color
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-muted/15 p-3">
      {pickerBody}
    </div>
  );
}
