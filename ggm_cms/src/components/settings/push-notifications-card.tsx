"use client";

import * as React from "react";
import { Bell, BellOff, CheckCircle2, Loader2, Send, Smartphone } from "lucide-react";
import { toast } from "sonner";
import {
  getUserPushStatusAction,
  removeOtherPushSubscriptionsAction,
  removePushSubscriptionAction,
  savePushSubscriptionAction,
  sendTestPushNotificationAction,
  dispatchDueCalendarRemindersAction,
  toggleUserPushPreferenceAction,
} from "@/app/(dashboard)/calendar/push-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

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

interface PushNotificationsCardProps {
  isAdmin: boolean;
}

export function PushNotificationsCard({ isAdmin }: PushNotificationsCardProps) {
  const [permission, setPermission] = React.useState<string>("checking");
  const [enabled, setEnabled] = React.useState(true);
  const [deviceCount, setDeviceCount] = React.useState(0);
  const [vapidPublicKey, setVapidPublicKey] = React.useState<string | null>(
    null
  );
  const [isSubscribedHere, setIsSubscribedHere] = React.useState(false);
  const [isBusy, setIsBusy] = React.useState(false);
  const [isTesting, setIsTesting] = React.useState(false);
  const [isDispatching, setIsDispatching] = React.useState(false);
  const [devicePlatform, setDevicePlatform] = React.useState<{
    isIos: boolean;
    isAndroid: boolean;
    isStandalone: boolean;
  }>({ isIos: false, isAndroid: false, isStandalone: false });

  const refreshStatus = React.useCallback(async () => {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setPermission("unsupported");
      return;
    }

    setPermission(Notification.permission);
    const [serverRes, reg] = await Promise.all([
      getUserPushStatusAction(),
      navigator.serviceWorker.getRegistration("/"),
    ]);

    if (serverRes.success && serverRes.data) {
      setEnabled(serverRes.data.enabled);
      setDeviceCount(serverRes.data.deviceCount);
      setVapidPublicKey(serverRes.data.vapidPublicKey);
    }

    if (reg) {
      const sub = await reg.pushManager.getSubscription();
      setIsSubscribedHere(Boolean(sub));
    } else {
      setIsSubscribedHere(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    async function init() {
      if (typeof window === "undefined") return;
      const ua = navigator.userAgent || "";
      const isIos = /iPad|iPhone|iPod/.test(ua);
      const isAndroid = /Android/i.test(ua);
      const isStandalone =
        window.matchMedia?.("(display-mode: standalone)").matches ||
        Boolean((navigator as { standalone?: boolean }).standalone);
      setDevicePlatform({ isIos, isAndroid, isStandalone });

      if (
        !("Notification" in window) ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window)
      ) {
        await Promise.resolve();
        if (!cancelled) setPermission("unsupported");
        return;
      }

      const [serverRes, reg] = await Promise.all([
        getUserPushStatusAction(),
        navigator.serviceWorker.getRegistration("/"),
      ]);
      if (cancelled) return;

      const perm = Notification.permission;
      setPermission(perm);
      if (serverRes.success && serverRes.data) {
        setEnabled(serverRes.data.enabled);
        setDeviceCount(serverRes.data.deviceCount);
        setVapidPublicKey(serverRes.data.vapidPublicKey);
      }

      let activeReg = reg;
      if (!activeReg && perm === "granted") {
        activeReg = await navigator.serviceWorker
          .register("/sw.js", { scope: "/" })
          .catch(() => undefined);
      }

      if (activeReg) {
        const sub = await activeReg.pushManager.getSubscription();
        if (!cancelled) setIsSubscribedHere(Boolean(sub));
        // Silently restore/sync existing browser subscription on login
        if (sub && perm === "granted") {
          const json = sub.toJSON();
          if (json.keys?.p256dh && json.keys?.auth) {
            await savePushSubscriptionAction({
              endpoint: sub.endpoint,
              p256dh: json.keys.p256dh,
              auth: json.keys.auth,
              userAgent: navigator.userAgent,
            });
          }
        }
      } else {
        setIsSubscribedHere(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubscribe = async () => {
    if (permission === "unsupported") {
      toast.error("Push notifications are not supported in this browser.");
      return;
    }
    if (!vapidPublicKey) {
      toast.error(
        "VAPID public key is missing. Add NEXT_PUBLIC_VAPID_PUBLIC_KEY to environment variables."
      );
      return;
    }

    setIsBusy(true);
    try {
      const permResult =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      setPermission(permResult);

      if (permResult !== "granted") {
        toast.error(
          permResult === "denied"
            ? "Notification permission was denied in browser settings."
            : "Notification permission was dismissed."
        );
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
      });
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
        });
      }

      const json = subscription.toJSON();
      const p256dh = json.keys?.p256dh ?? "";
      const auth = json.keys?.auth ?? "";

      const res = await savePushSubscriptionAction({
        endpoint: subscription.endpoint,
        p256dh,
        auth,
        userAgent: navigator.userAgent,
      });

      if (!res.success) {
        toast.error(res.error ?? "Failed to save push subscription.");
        return;
      }

      toast.success("This device is now subscribed to Calendar notifications.");
      await refreshStatus();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to enable push notifications."
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleUnsubscribe = async () => {
    setIsBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      const endpoint = sub?.endpoint ?? null;
      if (sub) {
        await sub.unsubscribe();
      }
      const res = await removePushSubscriptionAction(endpoint);
      if (!res.success) {
        toast.error(res.error ?? "Failed to unsubscribe.");
        return;
      }
      toast.success("Unsubscribed this device from push notifications.");
      await refreshStatus();
    } finally {
      setIsBusy(false);
    }
  };

  const handleClearOtherDevices = async () => {
    setIsBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (!sub) {
        const res = await removePushSubscriptionAction(null);
        if (!res.success) {
          toast.error(res.error ?? "Failed to clear subscriptions.");
          return;
        }
      } else {
        const res = await removeOtherPushSubscriptionsAction(sub.endpoint);
        if (!res.success) {
          toast.error(res.error ?? "Failed to clear other devices.");
          return;
        }
      }
      toast.success("Removed all other/stale device subscriptions.");
      await refreshStatus();
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleEnabled = async () => {
    setIsBusy(true);
    try {
      const next = !enabled;
      const res = await toggleUserPushPreferenceAction(next);
      if (!res.success) {
        toast.error(res.error ?? "Failed to update preference.");
        return;
      }
      setEnabled(next);
      toast.success(
        next ? "Push notifications enabled." : "Push notifications paused."
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleTestNotification = async () => {
    setIsTesting(true);
    try {
      const res = await sendTestPushNotificationAction();
      if (!res.success) {
        toast.error(res.error ?? "Failed to send test notification.");
        return;
      }
      toast.success(
        `Test notification sent to ${res.sentCount ?? 1} subscribed device(s).`
      );
    } finally {
      setIsTesting(false);
    }
  };

  const handleDispatchDue = async () => {
    setIsDispatching(true);
    try {
      const res = await dispatchDueCalendarRemindersAction();
      if (!res.success) {
        toast.error(res.error ?? "Failed to dispatch due reminders.");
        return;
      }
      toast.success(
        `Checked scheduled reminders: ${res.deliveriesSent ?? 0} notification(s) sent.`
      );
    } finally {
      setIsDispatching(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-primary" />
              Calendar Push Notifications
            </CardTitle>
            <CardDescription>
              Receive reminders for upcoming church events even when GGM CMS is
              closed.
            </CardDescription>
          </div>
          <Badge
            variant={permission === "granted" ? "secondary" : "outline"}
            className="capitalize"
          >
            Permission: {permission}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/20 p-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-medium text-foreground">
              {isSubscribedHere
                ? "This device is subscribed"
                : "This device is not subscribed"}
            </p>
            <p className="text-muted-foreground">
              Active devices on account: {deviceCount} • Status:{" "}
              {enabled ? "Enabled" : "Paused"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSubscribedHere ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBusy}
                onClick={() => void handleUnsubscribe()}
                className="gap-1.5"
              >
                <BellOff className="h-3.5 w-3.5" />
                Unsubscribe Device
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled={isBusy || permission === "unsupported"}
                onClick={() => void handleSubscribe()}
                className="gap-1.5"
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Smartphone className="h-3.5 w-3.5" />
                )}
                Subscribe This Device
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={() => void handleToggleEnabled()}
            >
              {enabled ? "Disable Notifications" : "Enable Notifications"}
            </Button>

            {deviceCount > 1 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isBusy}
                onClick={() => void handleClearOtherDevices()}
                className="text-muted-foreground hover:text-destructive"
              >
                Clear Other Devices ({deviceCount - 1})
              </Button>
            )}
          </div>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <div>
              <p className="text-sm font-medium">Admin Push Diagnostics</p>
              <p className="text-xs text-muted-foreground">
                Send an immediate test push notification to your subscribed
                devices.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isDispatching}
                onClick={() => void handleDispatchDue()}
              >
                {isDispatching && (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                )}
                Run Due Reminders
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isTesting}
                onClick={() => void handleTestNotification()}
                className="gap-1.5"
              >
                {isTesting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Test Notification
              </Button>
            </div>
          </div>
        )}

        {permission === "denied" && (
          <p className="flex items-center gap-1.5 text-xs text-amber-500">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            Notifications are blocked in your browser site settings. Allow
            notifications for this site and reload to subscribe.
          </p>
        )}

        {devicePlatform.isIos && !devicePlatform.isStandalone && (
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-200">
            <p className="font-semibold text-sky-400">
              iPhone / iPad Setup (Required for iOS Push)
            </p>
            <p className="mt-1 text-muted-foreground">
              1. Tap the <strong>Share</strong> button in Safari. 2. Tap{" "}
              <strong>Add to Home Screen</strong>. 3. Open{" "}
              <strong>GGM CMS</strong> from your Home Screen, then tap{" "}
              <strong>Subscribe This Device</strong>.
            </p>
          </div>
        )}

        {devicePlatform.isAndroid && permission !== "granted" && (
          <div className="rounded-lg border border-border/70 bg-muted/20 p-3 text-xs">
            <p className="font-semibold text-foreground">
              Android Chrome Setup
            </p>
            <p className="mt-1 text-muted-foreground">
              Tap <strong>Subscribe This Device</strong> above and choose{" "}
              <strong>Allow</strong> when Chrome asks for notification
              permission.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
