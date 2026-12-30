import type * as React from "react";
import {
  normalizeCalendarEventType,
  type CalendarEvent,
  type CalendarEventType,
} from "@/types/calendar";
import { LEVELS, type Level } from "@/types/people";

export const CALENDAR_COLOR_IDS = [
  "blue",
  "emerald",
  "violet",
  "amber",
  "orange",
  "red",
  "rose",
  "cyan",
  "slate",
] as const;

export type CalendarColorId = (typeof CALENDAR_COLOR_IDS)[number];
export type CalendarColorValue = CalendarColorId | `#${string}`;

export interface CalendarColorStyle {
  id: CalendarColorId | "custom";
  label: string;
  hex: string;
  splitHexes?: string[];
  swatch: string;
  pill: string;
  dot: string;
  badge: string;
  pillStyle?: React.CSSProperties;
  dotStyle?: React.CSSProperties;
  badgeStyle?: React.CSSProperties;
}

export const PRESET_COLOR_HEX: Record<CalendarColorId, string> = {
  blue: "#3B82F6",
  emerald: "#10B981",
  violet: "#8B5CF6",
  amber: "#F59E0B",
  orange: "#F97316",
  red: "#EF4444",
  rose: "#F43F5E",
  cyan: "#06B6D4",
  slate: "#64748B",
};

export function isValidHexColor(value: unknown): value is `#${string}` {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function normalizeHexColor(value: string): `#${string}` {
  const clean = value.trim().toUpperCase();
  return (isValidHexColor(clean) ? clean : "#3B82F6") as `#${string}`;
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = normalizeHexColor(hex).slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function resolveColorValueToHex(value: CalendarColorValue): string {
  if (value in PRESET_COLOR_HEX) {
    return PRESET_COLOR_HEX[value as CalendarColorId];
  }
  if (isValidHexColor(value)) {
    return normalizeHexColor(value);
  }
  return PRESET_COLOR_HEX.blue;
}

export const CALENDAR_COLOR_PALETTE: Record<CalendarColorId, CalendarColorStyle> =
  {
    blue: {
      id: "blue",
      label: "Blue",
      hex: PRESET_COLOR_HEX.blue,
      swatch: "bg-blue-500",
      pill: "border-blue-500/30 bg-blue-500/15 text-blue-700 dark:text-blue-300",
      dot: "bg-blue-500",
      badge:
        "border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400",
    },
    emerald: {
      id: "emerald",
      label: "Green",
      hex: PRESET_COLOR_HEX.emerald,
      swatch: "bg-emerald-500",
      pill: "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
      dot: "bg-emerald-500",
      badge:
        "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    },
    violet: {
      id: "violet",
      label: "Violet",
      hex: PRESET_COLOR_HEX.violet,
      swatch: "bg-violet-500",
      pill: "border-violet-500/30 bg-violet-500/15 text-violet-700 dark:text-violet-300",
      dot: "bg-violet-500",
      badge:
        "border-violet-500/40 bg-violet-500/10 text-violet-600 dark:text-violet-400",
    },
    amber: {
      id: "amber",
      label: "Yellow",
      hex: PRESET_COLOR_HEX.amber,
      swatch: "bg-amber-400",
      pill: "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300",
      dot: "bg-amber-400",
      badge:
        "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    },
    orange: {
      id: "orange",
      label: "Orange",
      hex: PRESET_COLOR_HEX.orange,
      swatch: "bg-orange-500",
      pill: "border-orange-500/35 bg-orange-500/15 text-orange-700 dark:text-orange-300",
      dot: "bg-orange-500",
      badge:
        "border-orange-500/40 bg-orange-500/10 text-orange-600 dark:text-orange-400",
    },
    red: {
      id: "red",
      label: "Red",
      hex: PRESET_COLOR_HEX.red,
      swatch: "bg-red-500",
      pill: "border-red-500/35 bg-red-500/15 text-red-700 dark:text-red-300",
      dot: "bg-red-500",
      badge:
        "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400",
    },
    rose: {
      id: "rose",
      label: "Rose",
      hex: PRESET_COLOR_HEX.rose,
      swatch: "bg-rose-500",
      pill: "border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300",
      dot: "bg-rose-500",
      badge:
        "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
    },
    cyan: {
      id: "cyan",
      label: "Cyan",
      hex: PRESET_COLOR_HEX.cyan,
      swatch: "bg-cyan-500",
      pill: "border-cyan-500/30 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
      dot: "bg-cyan-500",
      badge:
        "border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
    },
    slate: {
      id: "slate",
      label: "Neutral",
      hex: PRESET_COLOR_HEX.slate,
      swatch: "bg-slate-400",
      pill: "border-slate-500/30 bg-slate-500/15 text-slate-700 dark:text-slate-300",
      dot: "bg-slate-400",
      badge:
        "border-slate-500/40 bg-slate-500/10 text-slate-600 dark:text-slate-400",
    },
  };

export function getCalendarColorStyle(
  value: CalendarColorValue | undefined
): CalendarColorStyle {
  if (value && value in CALENDAR_COLOR_PALETTE) {
    return CALENDAR_COLOR_PALETTE[value as CalendarColorId];
  }
  if (value && isValidHexColor(value)) {
    const hex = normalizeHexColor(value);
    const [r, g, b] = hexToRgbTuple(hex);
    return {
      id: "custom",
      label: hex,
      hex,
      swatch: "",
      pill: "",
      dot: "",
      badge: "",
      pillStyle: {
        borderColor: `rgba(${r}, ${g}, ${b}, 0.42)`,
        backgroundColor: `rgba(${r}, ${g}, ${b}, 0.16)`,
        color: hex,
      },
      dotStyle: {
        backgroundColor: hex,
      },
      badgeStyle: {
        borderColor: `rgba(${r}, ${g}, ${b}, 0.45)`,
        backgroundColor: `rgba(${r}, ${g}, ${b}, 0.12)`,
        color: hex,
      },
    };
  }
  return CALENDAR_COLOR_PALETTE.slate;
}

export interface ChurchLevelCustomization {
  label: string;
  color: CalendarColorValue;
}

export interface CalendarColorConfig {
  eventTypes: Record<CalendarEventType, CalendarColorId>;
  churchLevels: Record<Level, ChurchLevelCustomization>;
}

export const STANDARD_EVENT_TYPE_COLORS: Record<
  CalendarEventType,
  CalendarColorId
> = {
  "Church Program": "blue",
  "Level Program": "emerald",
  "Special Event": "amber",
};

export const DEFAULT_CALENDAR_COLORS: CalendarColorConfig = {
  eventTypes: { ...STANDARD_EVENT_TYPE_COLORS },
  churchLevels: {
    Adult: { label: "IAM", color: "emerald" },
    "Young Adult": { label: "Young Adult", color: "cyan" },
    Singles: { label: "Singles", color: "violet" },
    Youth: { label: "JGEN", color: "blue" },
    Bridging: { label: "MOVE", color: "orange" },
    Kids: { label: "KIDSTORY", color: "amber" },
  },
};

export function normalizeCalendarColorConfig(
  raw: unknown
): CalendarColorConfig {
  const input =
    raw && typeof raw === "object"
      ? (raw as {
          churchLevels?: Record<
            string,
            Partial<ChurchLevelCustomization> | CalendarColorId
          >;
        })
      : {};

  const normalizedLevels = { ...DEFAULT_CALENDAR_COLORS.churchLevels };
  for (const lvl of LEVELS) {
    const incoming = input.churchLevels?.[lvl];
    if (
      typeof incoming === "string" &&
      (incoming in CALENDAR_COLOR_PALETTE || isValidHexColor(incoming))
    ) {
      normalizedLevels[lvl] = {
        ...DEFAULT_CALENDAR_COLORS.churchLevels[lvl],
        color: isValidHexColor(incoming)
          ? normalizeHexColor(incoming)
          : (incoming as CalendarColorId),
      };
    } else if (incoming && typeof incoming === "object") {
      const incColor = incoming.color;
      const validColor: CalendarColorValue =
        incColor && incColor in CALENDAR_COLOR_PALETTE
          ? (incColor as CalendarColorId)
          : isValidHexColor(incColor)
            ? normalizeHexColor(incColor)
            : DEFAULT_CALENDAR_COLORS.churchLevels[lvl].color;
      normalizedLevels[lvl] = {
        label:
          typeof incoming.label === "string" && incoming.label.trim()
            ? incoming.label.trim()
            : DEFAULT_CALENDAR_COLORS.churchLevels[lvl].label,
        color: validColor,
      };
    }
  }

  return {
    // Standard event types remain fixed
    eventTypes: { ...STANDARD_EVENT_TYPE_COLORS },
    churchLevels: normalizedLevels,
  };
}

export function getLevelDisplayLabel(
  level: string,
  config: CalendarColorConfig
): string {
  if (level in config.churchLevels) {
    return config.churchLevels[level as Level].label;
  }
  return level;
}

export function getEventAssignedLevels(
  ev: Pick<CalendarEvent, "ministry_levels" | "ministry_level" | "scope" | "owner_id">
): string[] {
  if (ev.ministry_levels && ev.ministry_levels.length > 0) {
    return ev.ministry_levels;
  }
  if (ev.ministry_level) {
    return [ev.ministry_level];
  }
  if (ev.scope === "Church Level" && ev.owner_id) {
    return [ev.owner_id];
  }
  return [];
}

export function isBagongSilangChurchEvent(
  ev: Pick<CalendarEvent, "scope" | "church_names" | "owner_id">
): boolean {
  if (ev.scope !== "Satellite Church") return false;
  if (
    ev.church_names?.some(
      (n) => n.trim().toLowerCase() === "ggm bagong silang"
    )
  ) {
    return true;
  }
  return (ev.owner_id ?? "").toLowerCase().includes("ggm bagong silang");
}

export function resolveCalendarEventColor(
  ev: Pick<
    CalendarEvent,
    | "event_type"
    | "scope"
    | "ministry_level"
    | "ministry_levels"
    | "owner_id"
    | "church_names"
  >,
  config: CalendarColorConfig
): CalendarColorStyle {
  // GGM Bagong Silang church-scoped events always use fixed Red
  if (isBagongSilangChurchEvent(ev)) {
    return CALENDAR_COLOR_PALETTE.red;
  }

  const levels = getEventAssignedLevels(ev);

  // Multi-level events split into equal color bands (half-half for 2 levels, etc.)
  if (levels.length > 1) {
    const hexes = levels.map((lvl) =>
      lvl in config.churchLevels
        ? resolveColorValueToHex(config.churchLevels[lvl as Level].color)
        : PRESET_COLOR_HEX.slate
    );
    const n = hexes.length;
    const pillStops = hexes
      .map((hex, i) => {
        const [r, g, b] = hexToRgbTuple(hex);
        const start = `${(i * 100) / n}%`;
        const end = `${((i + 1) * 100) / n}%`;
        return `rgba(${r}, ${g}, ${b}, 0.22) ${start}, rgba(${r}, ${g}, ${b}, 0.22) ${end}`;
      })
      .join(", ");
    const dotStops = hexes
      .map((hex, i) => {
        const start = `${(i * 100) / n}%`;
        const end = `${((i + 1) * 100) / n}%`;
        return `${hex} ${start}, ${hex} ${end}`;
      })
      .join(", ");

    return {
      id: "custom",
      label: levels.join(" / "),
      hex: hexes[0] ?? PRESET_COLOR_HEX.slate,
      splitHexes: hexes,
      swatch: "",
      pill: "border-slate-400/40 text-foreground",
      dot: "",
      badge: "border-slate-400/45 text-foreground",
      pillStyle: {
        backgroundImage: `linear-gradient(90deg, ${pillStops})`,
      },
      dotStyle: {
        backgroundImage: `linear-gradient(90deg, ${dotStops})`,
      },
      badgeStyle: {
        backgroundImage: `linear-gradient(90deg, ${pillStops})`,
      },
    };
  }

  if (levels.length === 1) {
    const lvl = levels[0]!;
    if (lvl in config.churchLevels) {
      return getCalendarColorStyle(config.churchLevels[lvl as Level].color);
    }
  }

  const normalizedType = normalizeCalendarEventType(ev.event_type);
  const typeColorId = STANDARD_EVENT_TYPE_COLORS[normalizedType] ?? "slate";
  return CALENDAR_COLOR_PALETTE[typeColorId] ?? CALENDAR_COLOR_PALETTE.slate;
}
