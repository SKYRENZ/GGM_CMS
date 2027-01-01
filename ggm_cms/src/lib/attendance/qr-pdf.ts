"use client";

import type { jsPDF as JsPdfDocument } from "jspdf";
import { encodePersonQrPayload } from "@/lib/attendance/qr";

export type QrPrintLayout = "single" | "sheet" | "pvc";

export interface QrPrintablePerson {
  id: string;
  full_name: string;
}

const CHURCH_LOGO_SRC = "/images/ggm-logo.jpg";
const CHURCH_NAME = "Galilean Gospel Mission";

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch(CHURCH_LOGO_SRC);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function drawPortraitQrCard(
  doc: JsPdfDocument,
  x: number,
  y: number,
  w: number,
  h: number,
  person: QrPrintablePerson,
  qrDataUrl: string,
  logoDataUrl: string | null,
  drawCutGuides = false
) {
  // White card background + crisp border
  doc.setFillColor(255, 255, 255);
  doc.rect(x, y, w, h, "F");

  doc.setDrawColor(51, 65, 85); // slate-700
  doc.setLineWidth(0.45);
  doc.rect(x + 0.8, y + 0.8, w - 1.6, h - 1.6, "S");

  if (drawCutGuides) {
    doc.setDrawColor(148, 163, 184); // slate-400
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([1.2, 1.2], 0);
    doc.rect(x, y, w, h, "S");
    doc.setLineDashPattern([], 0);
  }

  const centerX = x + w / 2;
  const scale = w / 53.98;

  // 1. Top: Church Logo
  if (logoDataUrl) {
    const logoSize = 14 * scale;
    doc.addImage(
      logoDataUrl,
      "JPEG",
      centerX - logoSize / 2,
      y + 4.2 * scale,
      logoSize,
      logoSize
    );
  }

  // 2. Middle Upper: Full Name (second largest element)
  doc.setTextColor(15, 23, 42);
  const nameFontSize =
    person.full_name.length > 22
      ? 8.5 * scale
      : person.full_name.length > 16
        ? 9.5 * scale
        : 11 * scale;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(nameFontSize);
  const wrappedName = doc.splitTextToSize(person.full_name, w - 8 * scale);
  doc.text(wrappedName.slice(0, 2), centerX, y + 24 * scale, {
    align: "center",
    baseline: "middle",
  });

  // 3. Center: Large QR Code (largest element)
  const qrSize = 37 * scale;
  doc.addImage(
    qrDataUrl,
    "PNG",
    centerX - qrSize / 2,
    y + 34.5 * scale,
    qrSize,
    qrSize
  );

  // 4. Bottom: Church Name
  doc.setTextColor(71, 85, 105);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2 * scale);
  doc.text(CHURCH_NAME, centerX, y + h - 5.2 * scale, {
    align: "center",
    baseline: "middle",
  });
}

export async function generateQrBulkPdf(
  people: QrPrintablePerson[],
  layout: QrPrintLayout,
  filenamePrefix = "ggm-qr-ids"
): Promise<void> {
  if (people.length === 0) return;

  const targetPeople = layout === "single" ? [people[0]!] : people;
  const [{ jsPDF }, QRCodeModule, logoDataUrl] = await Promise.all([
    import("jspdf"),
    import("qrcode"),
    loadLogoDataUrl(),
  ]);
  const QRCode = QRCodeModule.default;

  // Pre-generate QR data URLs in parallel
  const qrUrls = await Promise.all(
    targetPeople.map((p) =>
      QRCode.toDataURL(encodePersonQrPayload(p.id), {
        errorCorrectionLevel: "M",
        margin: 1,
        width: 380,
        color: { dark: "#0f172a", light: "#ffffff" },
      })
    )
  );

  if (layout === "sheet") {
    // A4 Portrait: 210mm x 297mm, 8 IDs per page (2 columns x 4 rows), proportional CR80 portrait
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const cols = 2;
    const rows = 4;
    const perPage = cols * rows;
    const cardW = 43.2; // proportional to 53.98 x 85.60
    const cardH = 68.5;
    const gapX = 18;
    const gapY = 4.2;
    const totalW = cols * cardW + (cols - 1) * gapX;
    const totalH = rows * cardH + (rows - 1) * gapY;
    const startX = (210 - totalW) / 2;
    const startY = (297 - totalH) / 2;

    targetPeople.forEach((person, idx) => {
      if (idx > 0 && idx % perPage === 0) {
        doc.addPage("a4", "portrait");
      }
      const posInPage = idx % perPage;
      const col = posInPage % cols;
      const row = Math.floor(posInPage / cols);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);

      drawPortraitQrCard(
        doc,
        x,
        y,
        cardW,
        cardH,
        person,
        qrUrls[idx]!,
        logoDataUrl,
        true
      );
    });

    doc.save(`${filenamePrefix}-a4-sheet.pdf`);
    return;
  }

  // Single ID or PVC Card Layout: exact CR80 Portrait (53.98mm x 85.60mm)
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [53.98, 85.6],
  });

  targetPeople.forEach((person, idx) => {
    if (idx > 0) {
      doc.addPage([53.98, 85.6], "portrait");
    }
    drawPortraitQrCard(
      doc,
      0,
      0,
      53.98,
      85.6,
      person,
      qrUrls[idx]!,
      logoDataUrl,
      false
    );
  });

  const suffix = layout === "single" ? "single-cr80" : "pvc-cr80";
  doc.save(`${filenamePrefix}-${suffix}.pdf`);
}
