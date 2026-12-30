import { jsPDF } from "jspdf";
import {
  getEventAssignedLevels,
  getLevelDisplayLabel,
  hexToRgbTuple,
  resolveCalendarEventColor,
  type CalendarColorConfig,
  type CalendarColorId,
  type CalendarColorValue,
} from "@/lib/calendar/colors";
import type { CalendarEvent } from "@/types/calendar";
import { LEVELS } from "@/types/people";

export type PrintPaperPreset = "A4" | "Letter" | "Legal" | "A3" | "Custom";
export type PrintOrientation = "landscape" | "portrait";
export type PrintRangeMode = "current" | "single" | "range" | "full_year";
export type PrintDensity = "compact" | "comfortable";

export interface CalendarPrintSettings {
  paperSize: PrintPaperPreset;
  customWidthMm: number;
  customHeightMm: number;
  orientation: PrintOrientation;
  rangeMode: PrintRangeMode;
  startYear: number;
  startMonth: number; // 1..12
  endYear: number;
  endMonth: number; // 1..12
  showLogo: boolean;
  showChurchName: boolean;
  showEventTimes: boolean;
  showLegend: boolean;
  colorMode: "color" | "bw";
  density: PrintDensity;
  includeOverflowAppendix: boolean;
  filterEventType: string; // "all" | CalendarEventType
  filterChurch: string; // "all" | churchName
  filterCrossZone: string; // "all" | zoneName
  filterLevel: string; // "all" | ministryLevel
}

export const PAPER_DIMENSIONS_MM: Record<
  Exclude<PrintPaperPreset, "Custom">,
  { width: number; height: number }
> = {
  A4: { width: 210, height: 297 },
  Letter: { width: 215.9, height: 279.4 },
  Legal: { width: 215.9, height: 355.6 },
  A3: { width: 297, height: 420 },
};

export function getOrientedPaperSizeMm(
  settings: Pick<
    CalendarPrintSettings,
    "paperSize" | "customWidthMm" | "customHeightMm" | "orientation"
  >
): { widthMm: number; heightMm: number } {
  const base =
    settings.paperSize === "Custom"
      ? {
          width: Math.max(100, Math.min(600, settings.customWidthMm || 210)),
          height: Math.max(100, Math.min(600, settings.customHeightMm || 297)),
        }
      : PAPER_DIMENSIONS_MM[settings.paperSize];

  const shortSide = Math.min(base.width, base.height);
  const longSide = Math.max(base.width, base.height);
  return settings.orientation === "landscape"
    ? { widthMm: longSide, heightMm: shortSide }
    : { widthMm: shortSide, heightMm: longSide };
}

export function expandPrintMonths(
  settings: Pick<
    CalendarPrintSettings,
    "rangeMode" | "startYear" | "startMonth" | "endYear" | "endMonth"
  >,
  currentYear: number,
  currentMonth: number
): Array<{ year: number; month: number }> {
  if (settings.rangeMode === "current") {
    return [{ year: currentYear, month: currentMonth }];
  }
  if (settings.rangeMode === "single") {
    return [{ year: settings.startYear, month: settings.startMonth }];
  }
  if (settings.rangeMode === "full_year") {
    return Array.from({ length: 12 }, (_, idx) => ({
      year: settings.startYear,
      month: idx + 1,
    }));
  }

  // Month range
  const startTotal = settings.startYear * 12 + (settings.startMonth - 1);
  const endTotal = settings.endYear * 12 + (settings.endMonth - 1);
  const lo = Math.min(startTotal, endTotal);
  const hi = Math.min(lo + 23, Math.max(startTotal, endTotal)); // Cap at 24 months

  const out: Array<{ year: number; month: number }> = [];
  for (let t = lo; t <= hi; t += 1) {
    out.push({ year: Math.floor(t / 12), month: (t % 12) + 1 });
  }
  return out;
}

const COLOR_RGB: Record<
  CalendarColorId,
  { fill: [number, number, number]; border: [number, number, number]; text: [number, number, number]; dot: [number, number, number] }
> = {
  blue: { fill: [219, 234, 254], border: [59, 130, 246], text: [29, 78, 216], dot: [37, 99, 235] },
  emerald: { fill: [209, 250, 229], border: [16, 185, 129], text: [4, 120, 87], dot: [16, 185, 129] },
  violet: { fill: [237, 233, 254], border: [139, 92, 246], text: [109, 40, 217], dot: [139, 92, 246] },
  amber: { fill: [254, 243, 199], border: [245, 158, 11], text: [180, 83, 9], dot: [245, 158, 11] },
  orange: { fill: [255, 237, 213], border: [249, 115, 22], text: [194, 65, 12], dot: [249, 115, 22] },
  red: { fill: [254, 226, 226], border: [239, 68, 68], text: [185, 28, 28], dot: [239, 68, 68] },
  rose: { fill: [255, 228, 230], border: [244, 63, 94], text: [190, 18, 60], dot: [244, 63, 94] },
  cyan: { fill: [207, 250, 254], border: [6, 182, 212], text: [14, 116, 144], dot: [6, 182, 212] },
  slate: { fill: [241, 245, 249], border: [148, 163, 184], text: [51, 65, 85], dot: [100, 116, 139] },
};

const BW_RGB = {
  fill: [241, 245, 249] as [number, number, number],
  border: [100, 116, 139] as [number, number, number],
  text: [15, 23, 42] as [number, number, number],
  dot: [51, 65, 85] as [number, number, number],
};

function resolvePdfRgb(colorVal: CalendarColorValue | undefined) {
  if (colorVal && colorVal in COLOR_RGB) {
    return COLOR_RGB[colorVal as CalendarColorId];
  }
  if (colorVal && colorVal.startsWith("#")) {
    const [r, g, b] = hexToRgbTuple(colorVal);
    const mix = (c: number, pct: number) =>
      Math.round(c + (255 - c) * pct);
    return {
      fill: [mix(r, 0.85), mix(g, 0.85), mix(b, 0.85)] as [number, number, number],
      border: [r, g, b] as [number, number, number],
      text: [Math.round(r * 0.72), Math.round(g * 0.72), Math.round(b * 0.72)] as [number, number, number],
      dot: [r, g, b] as [number, number, number],
    };
  }
  return COLOR_RGB.slate;
}

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatTime12hShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function getMonthGridDays(year: number, month: number): Date[] {
  const firstOfMonth = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const startDayOfWeek = firstOfMonth.getDay();
  const totalSlots = Math.ceil((startDayOfWeek + daysInMonth) / 7) * 7;

  const gridStart = new Date(firstOfMonth);
  gridStart.setDate(firstOfMonth.getDate() - startDayOfWeek);

  const days: Date[] = [];
  for (let i = 0; i < totalSlots; i += 1) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    days.push(d);
  }
  return days;
}

let cachedLogoDataUrl: string | null | undefined;

async function loadLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl !== undefined) return cachedLogoDataUrl;
  try {
    const res = await fetch("/images/ggm-logo.jpg");
    if (!res.ok) {
      cachedLogoDataUrl = null;
      return null;
    }
    const blob = await res.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    cachedLogoDataUrl = dataUrl;
    return dataUrl;
  } catch {
    cachedLogoDataUrl = null;
    return null;
  }
}

function truncateTextToWidth(
  doc: jsPDF,
  text: string,
  maxWidthMm: number
): string {
  if (doc.getTextWidth(text) <= maxWidthMm) return text;
  let out = text;
  while (out.length > 1 && doc.getTextWidth(`${out}…`) > maxWidthMm) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

export async function generateCalendarPdf(options: {
  months: Array<{ year: number; month: number }>;
  events: CalendarEvent[];
  colorConfig: CalendarColorConfig;
  settings: CalendarPrintSettings;
  onProgress?: (completed: number, total: number) => void;
}): Promise<Blob> {
  const { months, events, colorConfig, settings, onProgress } = options;
  const { widthMm, heightMm } = getOrientedPaperSizeMm(settings);
  const margin = 10;

  const doc = new jsPDF({
    orientation: settings.orientation,
    unit: "mm",
    format: [widthMm, heightMm],
  });

  const logoDataUrl = settings.showLogo ? await loadLogoDataUrl() : null;

  const eventsByDate = new Map<string, CalendarEvent[]>();
  for (const ev of events) {
    const key = toDateKey(new Date(ev.start_at));
    const list = eventsByDate.get(key) ?? [];
    list.push(ev);
    eventsByDate.set(key, list);
  }

  const overflowEntries: Array<{
    dateLabel: string;
    events: CalendarEvent[];
  }> = [];

  const weekdays = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

  for (let mIdx = 0; mIdx < months.length; mIdx += 1) {
    const { year, month } = months[mIdx]!;
    if (mIdx > 0) {
      doc.addPage([widthMm, heightMm], settings.orientation);
    }

    const contentW = widthMm - margin * 2;
    let cursorY = margin;

    // Header
    const headerH = settings.showLogo || settings.showChurchName ? 13 : 10;
    let titleStartX = margin;

    if (logoDataUrl) {
      try {
        doc.addImage(logoDataUrl, "JPEG", margin, cursorY, 10, 10);
        titleStartX = margin + 12.5;
      } catch {
        // Ignore image decode issues
      }
    }

    if (settings.showChurchName) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text("GALILEAN GOSPEL MISSION", titleStartX, cursorY + 3.5);
    }

    const monthTitle = new Date(year, month - 1, 1).toLocaleDateString(
      "en-US",
      { month: "long", year: "numeric" }
    );
    doc.setFont("helvetica", "bold");
    doc.setFontSize(settings.density === "compact" ? 16 : 18);
    doc.setTextColor(15, 23, 42);
    doc.text(
      monthTitle,
      titleStartX,
      settings.showChurchName ? cursorY + 9.5 : cursorY + 7
    );

    // Optional Legend on the right (GGM Bagong Silang MAIN + Church Levels)
    if (settings.showLegend) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      let lx = widthMm - margin;
      for (let i = LEVELS.length - 1; i >= 0; i -= 1) {
        const lvl = LEVELS[i]!;
        const cVal = colorConfig.churchLevels[lvl]?.color ?? "blue";
        const lbl = getLevelDisplayLabel(lvl, colorConfig);
        const rgb =
          settings.colorMode === "bw" ? BW_RGB : resolvePdfRgb(cVal);
        const tw = doc.getTextWidth(lbl);
        lx -= tw;
        doc.setTextColor(51, 65, 85);
        doc.text(lbl, lx, cursorY + 7.5);
        lx -= 2.8;
        doc.setFillColor(...rgb.dot);
        doc.circle(lx, cursorY + 6.7, 1.0, "F");
        lx -= 4.0;
      }

      const bsLabel = "GGM Bagong Silang (MAIN)";
      const bsRgb = settings.colorMode === "bw" ? BW_RGB : COLOR_RGB.red;
      lx -= doc.getTextWidth(bsLabel);
      doc.setTextColor(51, 65, 85);
      doc.text(bsLabel, lx, cursorY + 7.5);
      lx -= 2.8;
      doc.setFillColor(...bsRgb.dot);
      doc.circle(lx, cursorY + 6.7, 1.0, "F");
    }

    cursorY += headerH;

    // Grid dimensions
    const gridDays = getMonthGridDays(year, month);
    const weekCount = gridDays.length / 7;
    const weekdayHeaderH = 6.5;
    const gridH = heightMm - margin - cursorY - weekdayHeaderH;
    const rowH = gridH / weekCount;
    const colW = contentW / 7;

    // Weekday header bar
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, cursorY, contentW, weekdayHeaderH, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);

    for (let c = 0; c < 7; c += 1) {
      const cx = margin + c * colW;
      if (c > 0) {
        doc.line(cx, cursorY, cx, cursorY + weekdayHeaderH);
      }
      doc.text(weekdays[c]!, cx + colW / 2, cursorY + 4.4, {
        align: "center",
      });
    }

    const bodyTop = cursorY + weekdayHeaderH;
    const pillH = settings.density === "compact" ? 3.8 : 4.6;
    const pillGap = settings.density === "compact" ? 0.7 : 1.0;
    const fontSize = settings.density === "compact" ? 6.5 : 7.2;
    const dateHeaderOffset = 4.6;

    for (let r = 0; r < weekCount; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const dayObj = gridDays[r * 7 + c]!;
        const x = margin + c * colW;
        const y = bodyTop + r * rowH;
        const inMonth = dayObj.getMonth() + 1 === month;
        const key = toDateKey(dayObj);
        const dayEvents = eventsByDate.get(key) ?? [];

        // Cell background & border
        if (!inMonth) {
          doc.setFillColor(248, 250, 252);
          doc.rect(x, y, colW, rowH, "FD");
        } else {
          doc.setFillColor(255, 255, 255);
          doc.rect(x, y, colW, rowH, "FD");
        }

        // Date number
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.setTextColor(inMonth ? 15 : 148, inMonth ? 23 : 163, inMonth ? 42 : 184);
        doc.text(String(dayObj.getDate()), x + 1.8, y + 3.8);

        // Events inside cell
        const availableEventH = rowH - dateHeaderOffset - 1.5;
        const maxEventsWithoutOverflow = Math.max(
          1,
          Math.floor(availableEventH / (pillH + pillGap))
        );
        const hasOverflow = dayEvents.length > maxEventsWithoutOverflow;
        const renderCount = hasOverflow
          ? Math.max(0, maxEventsWithoutOverflow - 1)
          : dayEvents.length;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(fontSize);

        for (let i = 0; i < renderCount; i += 1) {
          const ev = dayEvents[i]!;
          const ey = y + dateHeaderOffset + i * (pillH + pillGap);
          const colorStyle = resolveCalendarEventColor(ev, colorConfig);
          const pillW = colW - 2.4;
          const label =
            settings.showEventTimes && !ev.is_all_day
              ? `${formatTime12hShort(ev.start_at)} ${ev.title}`
              : ev.title;

          if (
            settings.colorMode !== "bw" &&
            colorStyle.splitHexes &&
            colorStyle.splitHexes.length > 1
          ) {
            const segCount = colorStyle.splitHexes.length;
            const segW = pillW / segCount;
            for (let sIdx = 0; sIdx < segCount; sIdx += 1) {
              const segRgb = resolvePdfRgb(
                colorStyle.splitHexes[sIdx] as `#${string}`
              );
              doc.setFillColor(...segRgb.fill);
              doc.rect(x + 1.2 + sIdx * segW, ey, segW, pillH, "F");
            }
            doc.setDrawColor(148, 163, 184);
            doc.roundedRect(x + 1.2, ey, pillW, pillH, 0.8, 0.8, "D");
            doc.setTextColor(15, 23, 42);
            doc.text(
              truncateTextToWidth(doc, label, colW - 4.2),
              x + 2.0,
              ey + pillH - 1.1
            );
          } else {
            const rgb =
              settings.colorMode === "bw"
                ? BW_RGB
                : colorStyle.id === "custom"
                  ? resolvePdfRgb(colorStyle.hex as `#${string}`)
                  : COLOR_RGB[colorStyle.id] ?? COLOR_RGB.slate;

            doc.setFillColor(...rgb.fill);
            doc.setDrawColor(...rgb.border);
            doc.roundedRect(x + 1.2, ey, pillW, pillH, 0.8, 0.8, "FD");

            doc.setTextColor(...rgb.text);
            doc.text(
              truncateTextToWidth(doc, label, colW - 4.2),
              x + 2.0,
              ey + pillH - 1.1
            );
          }
        }

        if (hasOverflow) {
          const overflowCount = dayEvents.length - renderCount;
          const oy = y + dateHeaderOffset + renderCount * (pillH + pillGap);
          doc.setFont("helvetica", "bold");
          doc.setFontSize(fontSize);
          doc.setTextColor(37, 99, 235);
          doc.text(`+${overflowCount} more`, x + 1.8, oy + pillH - 1.0);

          if (inMonth && settings.includeOverflowAppendix) {
            overflowEntries.push({
              dateLabel: dayObj.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              }),
              events: dayEvents,
            });
          }
        }
      }
    }

    onProgress?.(mIdx + 1, months.length);
  }

  // Optional Overflow Event-Details Appendix
  if (settings.includeOverflowAppendix && overflowEntries.length > 0) {
    doc.addPage([widthMm, heightMm], settings.orientation);
    let ay = margin;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text("Calendar Event Details Appendix", margin, ay + 5);
    ay += 10;

    for (const entry of overflowEntries) {
      if (ay > heightMm - margin - 14) {
        doc.addPage([widthMm, heightMm], settings.orientation);
        ay = margin;
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(37, 99, 235);
      doc.text(entry.dateLabel, margin, ay + 4);
      ay += 5.5;

      for (const ev of entry.events) {
        if (ay > heightMm - margin - 8) {
          doc.addPage([widthMm, heightMm], settings.orientation);
          ay = margin;
        }
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(30, 41, 59);
        const levels = getEventAssignedLevels(ev);
        const scopeLabel =
          ev.scope === "Satellite Church" &&
          ev.church_names &&
          ev.church_names.length > 0
            ? `${ev.scope}: ${ev.church_names.join(", ")}`
            : ev.scope === "Church Level" && levels.length > 0
              ? `${ev.scope}: ${levels
                  .map((l) => getLevelDisplayLabel(l, colorConfig))
                  .join(", ")}`
              : `${ev.scope}${ev.owner_id ? `: ${ev.owner_id}` : ""}`;
        const venueLabel = ev.venue ? ` · Venue: ${ev.venue}` : "";
        const timePrefix = ev.is_all_day
          ? "Time not specified"
          : `${formatTime12hShort(ev.start_at)}–${formatTime12hShort(ev.end_at)}`;
        const line = `• ${timePrefix} | ${ev.title} (${ev.event_type} · ${scopeLabel}${venueLabel})`;
        doc.text(
          truncateTextToWidth(doc, line, widthMm - margin * 2 - 4),
          margin + 2,
          ay + 3.5
        );
        ay += 4.5;
      }
      ay += 2;
    }
  }

  return doc.output("blob");
}
