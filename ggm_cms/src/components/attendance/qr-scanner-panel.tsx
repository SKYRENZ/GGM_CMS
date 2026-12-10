"use client";

import * as React from "react";
import jsQR from "jsqr";
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Loader2,
  QrCode,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkInByQrAction } from "@/app/(dashboard)/attendance/actions";
import { parseAttendanceQrPayload } from "@/lib/attendance/qr";
import { cn } from "@/lib/utils";
import type {
  AttendanceRecord,
  UnifiedAttendanceSubject,
} from "@/types/attendance";

interface QrScannerPanelProps {
  eventId: string;
  records: AttendanceRecord[];
  subjectByKey: Map<string, UnifiedAttendanceSubject>;
  pendingSyncCount?: number;
  disabled?: boolean;
  onOptimisticQrCheckIn: (
    subject: UnifiedAttendanceSubject,
    qrPayload: string
  ) => void;
  onRecordSynced: (record: AttendanceRecord) => void;
}

interface ScanOutcome {
  status: "checked_in" | "already_present";
  name: string;
  level: string | null;
  crossZone: string | null;
  checkedInAt: string;
}

function formatTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function QrScannerPanel({
  eventId,
  records,
  subjectByKey,
  pendingSyncCount = 0,
  disabled = false,
  onOptimisticQrCheckIn,
  onRecordSynced,
}: QrScannerPanelProps) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const lastScanRef = React.useRef<{ payload: string; at: number }>({
    payload: "",
    at: 0,
  });

  const [isScanning, setIsScanning] = React.useState(false);
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [manualInput, setManualInput] = React.useState("");
  const [isFallbackFetching, setIsFallbackFetching] = React.useState(false);
  const [lastOutcome, setLastOutcome] = React.useState<ScanOutcome | null>(
    null
  );
  const [scanError, setScanError] = React.useState<string | null>(null);

  const stopCamera = React.useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsScanning(false);
  }, []);

  React.useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleQrDetected = React.useCallback(
    async (rawPayload: string) => {
      const trimmed = rawPayload.trim();
      if (!trimmed || disabled) return;

      const now = Date.now();
      if (
        lastScanRef.current.payload === trimmed &&
        now - lastScanRef.current.at < 2000
      ) {
        return;
      }
      lastScanRef.current = { payload: trimmed, at: now };
      setScanError(null);

      // 1. Parse QR locally (<1ms)
      const parsed = parseAttendanceQrPayload(trimmed);
      if (!parsed) {
        const msg = "Invalid QR code. Please scan a valid GGM CMS QR card.";
        setScanError(msg);
        toast.error(msg);
        return;
      }

      // 2. Local duplicate detection against cached/active records (0 Supabase queries)
      const existing = records.find((r) => {
        if (parsed.kind === "person") return r.person_id === parsed.id;
        if (parsed.kind === "profile") return r.profile_id === parsed.id;
        return r.person_id === parsed.id || r.profile_id === parsed.id;
      });

      if (existing) {
        setLastOutcome({
          status: "already_present",
          name: existing.person_name,
          level: existing.level,
          crossZone: existing.cross_zone,
          checkedInAt: existing.checked_in_at,
        });
        toast.info(
          `${existing.person_name} — Already Present (${formatTime(
            existing.checked_in_at
          )})`
        );
        return;
      }

      // 3. Look up person/profile in preloaded local directory (<1ms)
      const localSubject =
        parsed.kind === "person"
          ? subjectByKey.get(`person:${parsed.id}`)
          : parsed.kind === "profile"
            ? subjectByKey.get(`minister:${parsed.id}`)
            : subjectByKey.get(`person:${parsed.id}`) ??
              subjectByKey.get(`minister:${parsed.id}`);

      if (localSubject) {
        // Instant optimistic check-in; Supabase sync runs in the background
        const nowIso = new Date().toISOString();
        setLastOutcome({
          status: "checked_in",
          name: localSubject.name,
          level: localSubject.level,
          crossZone: localSubject.cross_zone,
          checkedInAt: nowIso,
        });
        toast.success(`Checked in ${localSubject.name}.`);
        onOptimisticQrCheckIn(localSubject, trimmed);
        return;
      }

      // 4. Fallback to server lookup only if not yet in local directory cache
      setIsFallbackFetching(true);
      try {
        const res = await checkInByQrAction({
          eventId,
          qrPayload: trimmed,
        });
        if (!res.success || !res.data) {
          const msg = res.error ?? "Failed to process QR check-in.";
          setScanError(msg);
          toast.error(msg);
          return;
        }
        const { status, record } = res.data;
        onRecordSynced(record);
        setLastOutcome({
          status:
            status === "already_checked_in" ? "already_present" : "checked_in",
          name: record.person_name,
          level: record.level,
          crossZone: record.cross_zone,
          checkedInAt: record.checked_in_at,
        });
        if (status === "already_checked_in") {
          toast.info(
            `${record.person_name} — Already Present (${formatTime(
              record.checked_in_at
            )})`
          );
        } else {
          toast.success(`Checked in ${record.person_name}.`);
        }
      } finally {
        setIsFallbackFetching(false);
      }
    },
    [
      disabled,
      eventId,
      onOptimisticQrCheckIn,
      onRecordSynced,
      records,
      subjectByKey,
    ]
  );

  React.useEffect(() => {
    if (!isScanning) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const scanFrame = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (
        video &&
        canvas &&
        video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: "dontInvert",
          });
          if (code?.data) {
            void handleQrDetected(code.data);
          }
        }
      }
      timer = setTimeout(scanFrame, 120);
    };

    timer = setTimeout(scanFrame, 150);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [handleQrDetected, isScanning]);

  async function startCamera() {
    if (disabled) return;
    setCameraError(null);
    setScanError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraError(
        "Camera access is not supported in this browser or requires HTTPS."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsScanning(true);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.message
          : "Unable to access camera. Check browser permissions."
      );
      stopCamera();
    }
  }

  const syncedCount = Math.max(0, records.length - pendingSyncCount);

  return (
    <div className="space-y-3">
      {/* Live Status Bar */}
      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
        <Badge variant="secondary">Present: {records.length}</Badge>
        <Badge
          variant="outline"
          className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
        >
          Synced: {syncedCount}
        </Badge>
        {pendingSyncCount > 0 && (
          <Badge
            variant="outline"
            className="border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
          >
            Pending Sync: {pendingSyncCount}
          </Badge>
        )}
      </div>

      {/* Camera Scanner Box */}
      <div className="overflow-hidden rounded-xl border border-border bg-muted/20">
        <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <QrCode className="h-4 w-4 text-primary" />
            <span>QR Scanner (Instant Mode)</span>
          </div>
          {isScanning ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={stopCamera}
              className="h-7 text-xs"
            >
              <CameraOff className="h-3.5 w-3.5" />
              Stop Camera
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => void startCamera()}
              disabled={disabled}
              className="h-7 text-xs"
            >
              <Camera className="h-3.5 w-3.5" />
              Start Camera
            </Button>
          )}
        </div>

        <div className="relative flex min-h-[190px] items-center justify-center bg-black/5 p-3">
          <video
            ref={videoRef}
            playsInline
            muted
            className={cn(
              "max-h-[250px] w-full rounded-lg object-cover",
              !isScanning && "hidden"
            )}
          />
          <canvas ref={canvasRef} className="hidden" />

          {!isScanning && (
            <div className="flex flex-col items-center gap-2 py-5 text-center">
              <Camera className="h-8 w-8 text-muted-foreground" />
              <p className="text-xs font-medium text-muted-foreground">
                Tap &ldquo;Start Camera&rdquo; to scan QR cards continuously, or
                use a hardware scanner below.
              </p>
            </div>
          )}

          {isFallbackFetching && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/50 backdrop-blur-[1px]">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          )}
        </div>

        {cameraError && (
          <div className="flex items-center gap-2 border-t border-destructive/20 bg-destructive/10 px-3.5 py-2 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{cameraError}</span>
          </div>
        )}
      </div>

      {/* Hardware Scanner / Manual Payload Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!manualInput.trim()) return;
          void handleQrDetected(manualInput);
          setManualInput("");
        }}
        className="flex items-center gap-2"
      >
        <Input
          value={manualInput}
          onChange={(e) => setManualInput(e.target.value)}
          placeholder="Or scan with USB/Bluetooth scanner / paste QR ID..."
          disabled={disabled}
          className="h-9 text-xs"
        />
        <Button
          type="submit"
          size="sm"
          variant="outline"
          disabled={disabled || !manualInput.trim()}
        >
          Check In
        </Button>
      </form>

      {/* Scan Error */}
      {scanError && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{scanError}</span>
        </div>
      )}

      {/* Last Scan Outcome Card */}
      {lastOutcome && (
        <div
          className={cn(
            "rounded-xl border p-3.5 text-xs",
            lastOutcome.status === "already_present"
              ? "border-amber-500/40 bg-amber-500/10"
              : "border-emerald-500/40 bg-emerald-500/10"
          )}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold">
              {lastOutcome.status === "already_present" ? (
                <>
                  <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span>Already Present</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Checked In</span>
                </>
              )}
            </div>
            <Badge variant="outline" className="tabular-nums">
              {formatTime(lastOutcome.checkedInAt)}
            </Badge>
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
            <div>
              <span className="text-muted-foreground">Name: </span>
              <span className="font-semibold">{lastOutcome.name}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Personal Level: </span>
              <span className="font-medium">{lastOutcome.level ?? "—"}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Cross Zone: </span>
              <span className="font-medium">
                {lastOutcome.crossZone ?? "—"}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
