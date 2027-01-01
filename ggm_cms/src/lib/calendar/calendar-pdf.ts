import type { jsPDF as JsPdfDocument } from "jspdf";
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

export interface AdaptiveWeekLayout {
  weekMaxEvents: number[];
  rowWeights: number[];
  rowHeightsMm: number[];
  pillH: number;
  pillGap: number;
  fontSize: number;
  isTightFit: boolean;
  denseDates: string[];
}

export function computeAdaptiveMonthLayout(options: {
  gridDays: Date[];
  eventsByDate: Map<string, CalendarEvent[]>;
  gridHeightMm: number;
  density: PrintDensity;
}): AdaptiveWeekLayout {
  const { gridDays, eventsByDate, gridHeightMm, density } = options;
  const weekCount = Math.max(1, Math.ceil(gridDays.length / 7));
  const dateHeaderOffset = 4.4;

  const weekMaxEvents: number[] = [];
  const rowWeights: number[] = [];

  for (let r = 0; r < weekCount; r += 1) {
    let maxEv = 0;
    for (let c = 0; c < 7; c += 1) {
      const dayObj = gridDays[r * 7 + c];
      if (!dayObj) continue;
      const key = `${dayObj.getFullYear()}-${String(dayObj.getMonth() + 1).padStart(2, "0")}-${String(dayObj.getDate()).padStart(2, "0")}`;
      const count = eventsByDate.get(key)?.length ?? 0;
      if (count > maxEv) maxEv = count;
    }
    weekMaxEvents.push(maxEv);
    rowWeights.push(1.1 + maxEv * 0.9);
  }

  const totalWeight = rowWeights.reduce((acc, w) => acc + w, 0) || 1;
  const rowHeightsMm = rowWeights.map((w) => (w / totalWeight) * gridHeightMm);

  const basePillH = density === "compact" ? 3.8 : 4.5;
  const baseGap = density === "compact" ? 0.65 : 0.9;
  const baseFont = density === "compact" ? 6.5 : 7.1;

  let minPerEvent = basePillH + baseGap;
  const denseDates: string[] = [];

  for (let r = 0; r < weekCount; r += 1) {
    const maxEv = weekMaxEvents[r] ?? 0;
    if (maxEv === 0) continue;
    const availH = Math.max(4, (rowHeightsMm[r] ?? 20) - dateHeaderOffset - 1.2);
    const perEv = availH / maxEv;
    if (perEv < minPerEvent) minPerEvent = perEv;

    if (perEv < 2.95) {
      for (let c = 0; c < 7; c += 1) {
        const dayObj = gridDays[r * 7 + c];
        if (!dayObj) continue;
        const key = `${dayObj.getFullYear()}-${String(dayObj.getMonth() + 1).padStart(2, "0")}-${String(dayObj.getDate()).padStart(2, "0")}`;
        if ((eventsByDate.get(key)?.length ?? 0) * 2.95 > availH) {
          denseDates.push(key);
        }
      }
    }
  }

  const scale = Math.min(1, Math.max(0.58, minPerEvent / (basePillH + baseGap)));
  const pillH = Math.max(2.3, Number((basePillH * scale).toFixed(2)));
  const pillGap = Math.max(0.3, Number((baseGap * scale).toFixed(2)));
  const fontSize = Math.max(5.0, Number((baseFont * Math.max(0.75, scale)).toFixed(2)));

  return {
    weekMaxEvents,
    rowWeights,
    rowHeightsMm,
    pillH,
    pillGap,
    fontSize,
    isTightFit: denseDates.length > 0,
    denseDates,
  };
}

function truncateTextToWidth(
  doc: JsPdfDocument,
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

  const { jsPDF } = await import("jspdf");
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

    // Grid dimensions & adaptive week-row distribution
    const gridDays = getMonthGridDays(year, month);
    const weekCount = gridDays.length / 7;
    const weekdayHeaderH = 6.5;
    const gridH = heightMm - margin - cursorY - weekdayHeaderH;
    const colW = contentW / 7;
    const layout = computeAdaptiveMonthLayout({
      gridDays,
      eventsByDate,
      gridHeightMm: gridH,
      density: settings.density,
    });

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
    const dateHeaderOffset = 4.4;
    let currentY = bodyTop;

    for (let r = 0; r < weekCount; r += 1) {
      const rowH = layout.rowHeightsMm[r] ?? gridH / weekCount;
      const y = currentY;
      currentY += rowH;

      for (let c = 0; c < 7; c += 1) {
        const dayObj = gridDays[r * 7 + c]!;
        const x = margin + c * colW;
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
        doc.text(String(dayObj.getDate()), x + 1.8, y + 3.6);

        if (dayEvents.length === 0) continue;

        // Fit ALL events for this date inside rowH without hiding any behind "+X more"
        const availableEventH = Math.max(3, rowH - dateHeaderOffset - 1.0);
        const perEventSlot = availableEventH / dayEvents.length;
        const cellGap = Math.min(layout.pillGap, Math.max(0.25, perEventSlot * 0.12));
        const cellPillH = Math.min(
          layout.pillH * 1.6,
          Math.max(2.1, perEventSlot - cellGap)
        );
        const canWrapTwoLines = cellPillH >= 6.4 && dayEvents.length <= 3;
        const cellFontSize = Math.min(
          layout.fontSize,
          Math.max(4.6, cellPillH * 1.55)
        );

        doc.setFont("helvetica", "normal");
        doc.setFontSize(cellFontSize);

        for (let i = 0; i < dayEvents.length; i += 1) {
          const ev = dayEvents[i]!;
          const ey = y + dateHeaderOffset + i * (cellPillH + cellGap);
          const colorStyle = resolveCalendarEventColor(ev, colorConfig);
          const pillW = colW - 2.4;
          const label =
            settings.showEventTimes && !ev.is_all_day
              ? `${formatTime12hShort(ev.start_at)} ${ev.title}`
              : ev.title;

          const lines: string[] = canWrapTwoLines
            ? (doc.splitTextToSize(label, colW - 4.2) as string[]).slice(0, 2)
            : [truncateTextToWidth(doc, label, colW - 4.2)];
          if (canWrapTwoLines && lines.length === 2) {
            const fullLines = doc.splitTextToSize(label, colW - 4.2) as string[];
            if (fullLines.length > 2) {
              lines[1] = truncateTextToWidth(doc, `${lines[1]}…`, colW - 4.2);
            }
          }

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
              doc.rect(x + 1.2 + sIdx * segW, ey, segW, cellPillH, "F");
            }
            doc.setDrawColor(148, 163, 184);
            doc.roundedRect(x + 1.2, ey, pillW, cellPillH, 0.7, 0.7, "D");
            doc.setTextColor(15, 23, 42);
          } else {
            const rgb =
              settings.colorMode === "bw"
                ? BW_RGB
                : colorStyle.id === "custom"
                  ? resolvePdfRgb(colorStyle.hex as `#${string}`)
                  : COLOR_RGB[colorStyle.id] ?? COLOR_RGB.slate;

            doc.setFillColor(...rgb.fill);
            doc.setDrawColor(...rgb.border);
            doc.roundedRect(x + 1.2, ey, pillW, cellPillH, 0.7, 0.7, "FD");
            doc.setTextColor(...rgb.text);
          }

          if (lines.length === 2) {
            doc.text(lines[0]!, x + 2.0, ey + cellPillH * 0.42);
            doc.text(lines[1]!, x + 2.0, ey + cellPillH * 0.84);
          } else {
            doc.text(lines[0]!, x + 2.0, ey + cellPillH * 0.72);
          }
        }

        if (
          inMonth &&
          settings.includeOverflowAppendix &&
          (layout.denseDates.includes(key) || dayEvents.length >= 3)
        ) {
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
