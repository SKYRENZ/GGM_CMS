"use client";

import * as React from "react";
import { Bell, X } from "lucide-react";
import { toast } from "sonner";
import { savePushSubscriptionAction } from "@/app/(dashboard)/calendar/push-actions";
import { Button } from "@/components/ui/button";

const DISMISS_KEY = "ggm_push_prompt_dismissed";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function ensureSubscribedAndSynced(): Promise<boolean> {
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!vapidPublicKey) return false;

  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
    });
  }

  const json = sub.toJSON();
  if (!json.keys?.p256dh || !json.keys?.auth) return false;

  const res = await savePushSubscriptionAction({
    endpoint: sub.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
    userAgent: navigator.userAgent,
  });
  return res.success;
}

interface AutoPushManagerProps {
  userId?: string | null;
  userRole?: string | null;
}

export function AutoPushManager({ userId, userRole }: AutoPushManagerProps) {
  const [showPrompt, setShowPrompt] = React.useState(false);
  const [isIosInstallPrompt, setIsIosInstallPrompt] = React.useState(false);
  const [isEnabling, setIsEnabling] = React.useState(false);

  React.useEffect(() => {
    if (!userId || userRole === "member" || typeof window === "undefined") {
      return;
    }

    let cancelled = false;
    async function init() {
      const ua = navigator.userAgent || "";
      const isIos = /iPad|iPhone|iPod/.test(ua);
      const isStandalone =
        window.matchMedia?.("(display-mode: standalone)").matches ||
        Boolean((navigator as { standalone?: boolean }).standalone);

      let dismissed = false;
      try {
        dismissed = window.localStorage.getItem(DISMISS_KEY) === "true";
      } catch {
        dismissed = false;
      }

      const supported =
        "Notification" in window &&
        "serviceWorker" in navigator &&
        "PushManager" in window;

      if (!supported) {
        if (isIos && !isStandalone && !dismissed && !cancelled) {
          setIsIosInstallPrompt(true);
          setShowPrompt(true);
        }
        return;
      }

      const perm = Notification.permission;
      if (perm === "granted") {
        await ensureSubscribedAndSynced().catch(() => false);
        return;
      }

      if (perm === "default" && !dismissed && !cancelled) {
        setIsIosInstallPrompt(isIos && !isStandalone);
        setShowPrompt(true);
      }
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, [userId, userRole]);

  const handleDismiss = () => {
    setShowPrompt(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, "true");
    } catch {
      // Ignore storage errors
    }
  };

  const handleEnable = async () => {
    setIsEnabling(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        handleDismiss();
        if (perm === "denied") {
          toast.error(
            "Notifications blocked. You can enable them later in browser site settings and Settings."
          );
        }
        return;
      }

      const ok = await ensureSubscribedAndSynced();
      setShowPrompt(false);
      if (ok) {
        toast.success("Calendar push notifications enabled on this device.");
      } else {
        toast.error("Could not register device push subscription.");
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to enable push notifications."
      );
    } finally {
      setIsEnabling(false);
    }
  };

  if (!showPrompt) return null;

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[calc(100vw-2rem)] max-w-sm rounded-xl border border-border bg-card p-3.5 shadow-xl">
      <div className="flex items-start gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Bell className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-semibold text-foreground">
            {isIosInstallPrompt
              ? "Install GGM CMS for iPhone Alerts"
              : "Enable Calendar Notifications"}
          </p>
          <p className="text-[11px] leading-snug text-muted-foreground">
            {isIosInstallPrompt
              ? "Tap Safari Share → Add to Home Screen, then open GGM CMS from your Home Screen to enable push reminders."
              : "Get notified about upcoming church services and scheduled events."}
          </p>
          <div className="flex items-center gap-2 pt-1.5">
            {!isIosInstallPrompt && (
              <Button
                type="button"
                size="sm"
                className="h-7 px-2.5 text-xs"
                disabled={isEnabling}
                onClick={() => void handleEnable()}
              >
                {isEnabling ? "Enabling..." : "Enable"}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={handleDismiss}
            >
              {isIosInstallPrompt ? "Got it" : "Not Now"}
            </Button>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="text-muted-foreground hover:text-foreground"
          aria-label="Dismiss notification prompt"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
