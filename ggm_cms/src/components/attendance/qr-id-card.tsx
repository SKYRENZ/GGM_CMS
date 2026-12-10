"use client";

import * as React from "react";
import QRCode from "qrcode";
import { Download, Printer, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  encodePersonQrPayload,
  encodeProfileQrPayload,
} from "@/lib/attendance/qr";

interface QrIdCardProps {
  identityKind: "person" | "profile";
  identityId: string;
  fullName: string;
  personalLevel?: string | null;
  compact?: boolean;
}

const CHURCH_LOGO_SRC = "/images/ggm-logo.jpg";
const CHURCH_NAME = "Galilean Gospel Mission";

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "ggm-member"
  );
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function QrIdCard({
  identityKind,
  identityId,
  fullName,
  compact = false,
}: QrIdCardProps) {
  const [qrDataUrl, setQrDataUrl] = React.useState<string>("");
  const [isViewOpen, setIsViewOpen] = React.useState(false);

  const payload = React.useMemo(
    () =>
      identityKind === "person"
        ? encodePersonQrPayload(identityId)
        : encodeProfileQrPayload(identityId),
    [identityId, identityKind]
  );

  React.useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(payload, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 440,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
    }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [payload]);

  async function handleDownloadPng() {
    // 300 DPI CR80 Portrait: 53.98mm x 85.60mm -> 638 x 1011 px
    const width = 638;
    const height = 1011;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Clean white card background + crisp outer border for cutting/lamination
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, width - 24, height - 24);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, width - 48, height - 48);

    // 1. Top: Church Logo
    const logoImg = await loadImage(CHURCH_LOGO_SRC);
    if (logoImg) {
      const logoSize = 148;
      ctx.drawImage(logoImg, (width - logoSize) / 2, 46, logoSize, logoSize);
    }

    // 2. Middle Upper: Full Name (second largest element)
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "center";
    const nameText = fullName.trim();
    const fontSize = nameText.length > 22 ? 32 : nameText.length > 16 ? 36 : 40;
    ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(nameText, width / 2, 256, width - 84);

    // 3. Center: Large QR Code (largest element)
    const qrUrl =
      qrDataUrl ||
      (await QRCode.toDataURL(payload, {
        errorCorrectionLevel: "M",
        margin: 2,
        width: 440,
      }));
    const qrImg = await loadImage(qrUrl);
    if (qrImg) {
      const qrSize = 430;
      ctx.drawImage(qrImg, (width - qrSize) / 2, 316, qrSize, qrSize);
    }

    // 4. Bottom: Church Name
    ctx.fillStyle = "#475569";
    ctx.font = "600 24px system-ui, -apple-system, sans-serif";
    ctx.fillText(CHURCH_NAME, width / 2, 932);

    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `${sanitizeFilename(fullName)}-qr-id.png`;
    link.click();
  }

  function handlePrintCard() {
    if (!qrDataUrl) return;
    const printWin = window.open("", "_blank", "width=420,height=560");
    if (!printWin) return;

    const absoluteLogoUrl = `${window.location.origin}${CHURCH_LOGO_SRC}`;

    printWin.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>${escapeHtml(fullName)} - QR ID</title>
  <style>
    @page {
      size: 53.98mm 85.60mm;
      margin: 0;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: system-ui, -apple-system, sans-serif;
      background: #f8fafc;
    }
    .cr80-card {
      width: 53.98mm;
      height: 85.60mm;
      background: #ffffff;
      border: 1.5px solid #334155;
      border-radius: 3mm;
      padding: 4mm 4mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      text-align: center;
      color: #0f172a;
    }
    .logo {
      width: 14.5mm;
      height: 14.5mm;
      object-fit: contain;
      display: block;
    }
    .full-name {
      font-size: 11pt;
      font-weight: 700;
      line-height: 1.2;
      word-break: break-word;
      padding: 0 1mm;
    }
    .qr-img {
      width: 37mm;
      height: 37mm;
      display: block;
    }
    .church-name {
      font-size: 7.5pt;
      font-weight: 600;
      color: #475569;
      letter-spacing: 0.02em;
    }
    @media print {
      body {
        background: #ffffff;
        padding: 0;
      }
      .cr80-card {
        border: 1.5px solid #334155;
        border-radius: 2mm;
      }
    }
  </style>
</head>
<body>
  <div class="cr80-card">
    <img class="logo" src="${absoluteLogoUrl}" alt="GGM Logo" />
    <div class="full-name">${escapeHtml(fullName)}</div>
    <img class="qr-img" src="${qrDataUrl}" alt="Attendance QR Code" />
    <div class="church-name">${escapeHtml(CHURCH_NAME)}</div>
  </div>
</body>
</html>`);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 200);
  }

  const cardPreview = (
    <div
      className="mx-auto flex w-full max-w-[244px] flex-col items-center justify-between rounded-xl border-2 border-slate-700 bg-white px-4 py-4 text-center text-slate-900 shadow-sm ring-1 ring-slate-300 ring-offset-2"
      style={{ aspectRatio: "53.98 / 85.60" }}
    >
      {/* Top: Church Logo */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={CHURCH_LOGO_SRC}
        alt="Galilean Gospel Mission Logo"
        className="h-16 w-16 rounded-md object-contain"
      />

      {/* Middle Upper: Full Name */}
      <p className="w-full break-words text-base font-bold leading-tight text-slate-900">
        {fullName}
      </p>

      {/* Center: Large QR Code */}
      <div className="flex items-center justify-center">
        {qrDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qrDataUrl}
            alt={`Attendance QR for ${fullName}`}
            className="h-40 w-40 rounded-sm"
          />
        ) : (
          <div className="h-40 w-40 animate-pulse rounded bg-slate-100" />
        )}
      </div>

      {/* Bottom: Church Name */}
      <p className="text-[11px] font-semibold tracking-wide text-slate-500">
        {CHURCH_NAME}
      </p>
    </div>
  );

  return (
    <div className="space-y-3">
      {!compact && cardPreview}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setIsViewOpen(true)}
        >
          <QrCode className="h-3.5 w-3.5" />
          View QR
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void handleDownloadPng()}
        >
          <Download className="h-3.5 w-3.5" />
          Download QR
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handlePrintCard}
          disabled={!qrDataUrl}
        >
          <Printer className="h-3.5 w-3.5" />
          Print QR
        </Button>
      </div>

      <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Attendance QR Card</DialogTitle>
            <DialogDescription>
              CR80 Portrait (53.98mm × 85.60mm) · Scan at Attendance Check-In.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">{cardPreview}</div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleDownloadPng()}
            >
              <Download className="h-3.5 w-3.5" />
              Download QR
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handlePrintCard}
              disabled={!qrDataUrl}
            >
              <Printer className="h-3.5 w-3.5" />
              Print QR
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
