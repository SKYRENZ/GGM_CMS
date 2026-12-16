"use client";

import * as React from "react";
import jsQR from "jsqr";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Loader2,
  QrCode,
  Search,
  Volume2,
  VolumeX,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkInByQrAction } from "@/app/(dashboard)/attendance/actions";
import { useTutorial } from "@/components/tutorials/tutorial-provider";
import { SANDBOX_QR_DEMO_CODES } from "@/lib/tutorials/tutorial-sandbox";
import { parseAttendanceQrPayload } from "@/lib/attendance/qr";
import { cn } from "@/lib/utils";
import type {
  AttendanceRecord,
  UnifiedAttendanceSubject,
} from "@/types/attendance";

interface QrScannerPanelProps {
  eventId: string;
  eventTitle?: string;
  eventDate?: string;
  records: AttendanceRecord[];
  subjectByKey: Map<string, UnifiedAttendanceSubject>;
  pendingSyncCount?: number;
  isOnline?: boolean;
  disabled?: boolean;
  fullScreen?: boolean;
  autoStart?: boolean;
  onClose?: () => void;
  onSwitchToManual?: () => void;
  onOptimisticQrCheckIn: (
    subject: UnifiedAttendanceSubject,
    qrPayload: string
  ) => void;
  onRecordSynced: (record: AttendanceRecord) => void;
}

interface ScanOutcome {
  id: string;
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

function playScanBeep(kind: "success" | "duplicate") {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(
      kind === "success" ? 1046.5 : 620,
      ctx.currentTime
    );
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    // Ignore audio errors when autoplay/audio context is blocked
  }
}

export function QrScannerPanel({
  eventId,
  eventTitle,
  eventDate,
  records,
  subjectByKey,
  pendingSyncCount = 0,
  isOnline = true,
  disabled = false,
  fullScreen = false,
  autoStart = false,
  onClose,
  onSwitchToManual,
  onOptimisticQrCheckIn,
  onRecordSynced,
}: QrScannerPanelProps) {
  const { isSandboxMode, sandboxSubjects } = useTutorial();
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const lastScanRef = React.useRef<{ payload: string; at: number }>({
    payload: "",
    at: 0,
  });

  const [isScanning, setIsScanning] = React.useState(false);
  const [soundEnabled, setSoundEnabled] = React.useState(true);
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [manualInput, setManualInput] = React.useState("");
  const [isFallbackFetching, setIsFallbackFetching] = React.useState(false);
  const [lastOutcome, setLastOutcome] = React.useState<ScanOutcome | null>(
    null
  );
  const [recentScans, setRecentScans] = React.useState<ScanOutcome[]>([]);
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

  const startCamera = React.useCallback(async () => {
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
  }, [disabled, stopCamera]);

  React.useEffect(() => {
    if (!autoStart || disabled) {
      return () => {
        stopCamera();
      };
    }

    let cancelled = false;
    async function bootCamera() {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        if (!cancelled) {
          setCameraError(
            "Camera access is not supported in this browser or requires HTTPS."
          );
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        if (!cancelled) {
          setIsScanning(true);
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error
              ? err.message
              : "Unable to access camera. Check browser permissions."
          );
        }
      }
    }

    void bootCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [autoStart, disabled, stopCamera]);

  const pushOutcome = React.useCallback(
    (outcome: ScanOutcome) => {
      setLastOutcome(outcome);
      setRecentScans((prev) => [outcome, ...prev].slice(0, 10));
      if (soundEnabled) {
        playScanBeep(
          outcome.status === "already_present" ? "duplicate" : "success"
        );
      }
    },
    [soundEnabled]
  );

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

      // 0. Tutorial Sandbox Mode demo QR codes (before production QR parsing)
      if (isSandboxMode) {
        const demoCode = SANDBOX_QR_DEMO_CODES.find(
          (c) => c.token.toLowerCase() === trimmed.toLowerCase()
        );
        const demoSubject = demoCode
          ? sandboxSubjects.find((s) => s.subject_key === demoCode.subjectKey)
          : sandboxSubjects.find((s) => s.subject_key === trimmed);

        if (demoSubject) {
          const already = records.some(
            (r) =>
              (demoSubject.person_id && r.person_id === demoSubject.person_id) ||
              r.person_name === demoSubject.name
          );
          const nowIso = new Date().toISOString();
          pushOutcome({
            id: `${Date.now()}-${demoSubject.subject_key}`,
            status: already ? "already_present" : "checked_in",
            name: demoSubject.name,
            level: demoSubject.level,
            crossZone: demoSubject.cross_zone,
            checkedInAt: nowIso,
          });
          if (!already) {
            onOptimisticQrCheckIn(demoSubject, trimmed);
          }
          return;
        }
        const msg = "Demo QR not recognized. Tap a Demo QR Code below.";
        setScanError(msg);
        toast.error(msg);
        return;
      }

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
        pushOutcome({
          id: `${Date.now()}-${existing.id}`,
          status: "already_present",
          name: existing.person_name,
          level: existing.level,
          crossZone: existing.cross_zone,
          checkedInAt: existing.checked_in_at,
        });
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
        const nowIso = new Date().toISOString();
        pushOutcome({
          id: `${Date.now()}-${localSubject.subject_key}`,
          status: "checked_in",
          name: localSubject.name,
          level: localSubject.level,
          crossZone: localSubject.cross_zone,
          checkedInAt: nowIso,
        });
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
        pushOutcome({
          id: `${Date.now()}-${record.id}`,
          status:
            status === "already_checked_in" ? "already_present" : "checked_in",
          name: record.person_name,
          level: record.level,
          crossZone: record.cross_zone,
          checkedInAt: record.checked_in_at,
        });
      } finally {
        setIsFallbackFetching(false);
      }
    },
    [
      disabled,
      eventId,
      isSandboxMode,
      onOptimisticQrCheckIn,
      onRecordSynced,
      pushOutcome,
      records,
      sandboxSubjects,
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
      timer = setTimeout(scanFrame, 110);
    };

    timer = setTimeout(scanFrame, 120);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [handleQrDetected, isScanning]);

  const syncedCount = Math.max(0, records.length - pendingSyncCount);

  const cameraViewport = (
    <div
      className={cn(
        "relative flex flex-1 items-center justify-center overflow-hidden bg-black",
        fullScreen ? "min-h-[300px] lg:min-h-[460px] lg:rounded-xl" : "min-h-[200px] rounded-xl"
      )}
    >
      <video
        ref={videoRef}
        playsInline
        muted
        className={cn(
          "h-full w-full object-cover",
          !isScanning && "hidden"
        )}
      />
      <canvas ref={canvasRef} className="hidden" />

      {/* Target reticle */}
      {isScanning && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-52 w-52 rounded-2xl border-2 border-primary/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)] sm:h-64 sm:w-64" />
        </div>
      )}

      {!isScanning && (
        <div className="flex flex-col items-center gap-3 px-6 py-10 text-center text-white">
          <Camera className="h-10 w-10 text-white/70" />
          <p className="max-w-xs text-xs text-white/80">
            Tap &ldquo;Start Camera&rdquo; for continuous scanning, or use a
            hardware scanner below.
          </p>
          <Button
            type="button"
            size="sm"
            onClick={() => void startCamera()}
            disabled={disabled}
          >
            <Camera className="h-4 w-4" />
            Start Camera
          </Button>
        </div>
      )}

      {/* Top camera overlay banner for instant scan / duplicate feedback */}
      {lastOutcome && (
        <div
          className={cn(
            "absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md",
            lastOutcome.status === "already_present"
              ? "border-amber-400/60 bg-amber-950/85 text-amber-100"
              : "border-emerald-400/60 bg-emerald-950/85 text-emerald-50"
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            {lastOutcome.status === "already_present" ? (
              <Clock className="h-4 w-4 shrink-0 text-amber-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <div className="min-w-0">
              <p className="truncate font-bold">{lastOutcome.name}</p>
              <p className="truncate text-[11px] opacity-90">
                {lastOutcome.status === "already_present"
                  ? `Already Present • ${formatTime(lastOutcome.checkedInAt)}`
                  : `Checked In • ${lastOutcome.level ?? "Member"}`}
              </p>
            </div>
          </div>
          <Badge
            variant="outline"
            className="shrink-0 border-white/25 text-white tabular-nums"
          >
            {formatTime(lastOutcome.checkedInAt)}
          </Badge>
        </div>
      )}

      {isFallbackFetching && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[1px]">
          <Loader2 className="h-7 w-7 animate-spin text-white" />
        </div>
      )}
    </div>
  );

  const hardwareInput = (
    <div className="space-y-2">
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
          placeholder="USB/Bluetooth scanner or paste QR ID..."
          disabled={disabled}
          className="h-9 text-xs"
        />
        <Button
          type="submit"
          size="sm"
          variant="outline"
          disabled={disabled || !manualInput.trim()}
        >
          Scan
        </Button>
      </form>
      {isSandboxMode && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
          <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            Demo QR Codes (Tutorial Sandbox)
          </p>
          <p className="mt-0.5 text-[10px] text-amber-700/90 dark:text-amber-300/80">
            Click a demo QR badge to simulate a scan without saving to production:
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SANDBOX_QR_DEMO_CODES.map((demo) => (
              <Button
                key={demo.token}
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                className="h-7 gap-1 border-amber-500/40 bg-background/80 text-[11px]"
                onClick={() => void handleQrDetected(demo.token)}
              >
                <QrCode className="h-3 w-3 text-primary" />
                {demo.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const recentScansList = (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
        <span>Recent Scans</span>
        <span>{recentScans.length}</span>
      </div>
      {recentScans.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
          Waiting for first scan...
        </p>
      ) : (
        <div className="max-h-[320px] divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
          {recentScans.map((scan) => (
            <div
              key={scan.id}
              className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2">
                {scan.status === "already_present" ? (
                  <Clock className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                )}
                <div className="min-w-0">
                  <p className="truncate font-semibold">{scan.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {scan.status === "already_present"
                      ? "Already Present"
                      : scan.level ?? "Checked In"}
                    {scan.crossZone ? ` · ${scan.crossZone}` : ""}
                  </p>
                </div>
              </div>
              <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                {formatTime(scan.checkedInAt)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (fullScreen) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="QR Scanner"
        className="fixed inset-0 z-50 flex flex-col bg-background"
      >
        {/* Always-Visible Sticky Header */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {onClose && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                className="h-8 px-2"
              >
                <ArrowLeft className="h-4 w-4" />
                Exit
              </Button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <QrCode className="h-4 w-4 shrink-0 text-primary" />
                <span className="truncate text-sm font-bold">
                  {eventTitle ?? "QR Attendance Scanner"}
                </span>
              </div>
              {eventDate && (
                <p className="truncate text-[11px] text-muted-foreground">
                  {eventDate}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
            <Badge variant="secondary">Present: {records.length}</Badge>
            <Badge
              variant="outline"
              className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            >
              Synced: {syncedCount}
            </Badge>
            <Badge
              variant="outline"
              className={cn(
                pendingSyncCount > 0
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  : "text-muted-foreground"
              )}
            >
              Pending: {pendingSyncCount}
            </Badge>
            {!isOnline && (
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
              >
                <WifiOff className="mr-1 h-3 w-3" />
                Offline
              </Badge>
            )}
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-label={soundEnabled ? "Mute beep" : "Enable beep"}
              title={soundEnabled ? "Sound On" : "Sound Muted"}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
            </Button>
            {isScanning && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={stopCamera}
                className="h-8 text-xs"
              >
                <CameraOff className="h-3.5 w-3.5" />
                Pause
              </Button>
            )}
            {onSwitchToManual && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  stopCamera();
                  onSwitchToManual();
                }}
                className="h-8 text-xs"
              >
                <Search className="h-3.5 w-3.5" />
                Manual Search
              </Button>
            )}
          </div>
        </header>

        {/* Body: Mobile full-screen camera + Desktop split layout */}
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-3 sm:p-5 lg:grid lg:grid-cols-12 lg:overflow-hidden">
          <div className="flex flex-1 flex-col gap-3 lg:col-span-7 lg:min-h-0">
            {cameraViewport}
            {cameraError && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{cameraError}</span>
              </div>
            )}
            {scanError && (
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{scanError}</span>
              </div>
            )}
            {hardwareInput}
          </div>

          <div className="flex flex-col gap-4 lg:col-span-5 lg:overflow-y-auto">
            <div className="hidden grid-cols-3 gap-2.5 lg:grid">
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[11px] text-muted-foreground">Present</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">
                  {records.length}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[11px] text-muted-foreground">Synced</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {syncedCount}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[11px] text-muted-foreground">
                  Pending Sync
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                  {pendingSyncCount}
                </p>
              </div>
            </div>

            {recentScansList}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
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
      {cameraViewport}
      {cameraError && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{cameraError}</span>
        </div>
      )}
      {hardwareInput}
      {scanError && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{scanError}</span>
        </div>
      )}
      {recentScansList}
    </div>
  );
}
