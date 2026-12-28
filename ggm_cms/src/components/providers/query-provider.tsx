"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  idbEnqueueSyncItem,
  idbGetSyncQueue,
  type SyncMutationKind,
} from "@/lib/offline/idb";
import {
  flushOfflineSyncQueue,
  isLikelyNetworkError,
} from "@/lib/offline/sync-engine";
import { recordRevalidationEvent } from "@/lib/perf/logger";

export type SyncState = "idle" | "syncing" | "synced" | "offline" | "error";

interface OfflineSyncContextValue {
  state: SyncState;
  isOnline: boolean;
  pendingCount: number;
  syncNow: () => Promise<void>;
  enqueueOfflineMutation: (
    kind: SyncMutationKind,
    payload: Record<string, unknown>
  ) => Promise<void>;
  runWithBackgroundSync: <T>(options: {
    action: () => Promise<{ success: boolean; data?: T; error?: string }>;
    offlineKind?: SyncMutationKind;
    offlinePayload?: Record<string, unknown>;
    onSynced?: (data: T) => void;
    onQueuedOffline?: () => void;
    onError?: (message: string) => void;
  }) => Promise<{ queued: boolean; success: boolean; data?: T }>;
}

const OfflineSyncContext =
  React.createContext<OfflineSyncContextValue | null>(null);

export function useSyncStatus(): OfflineSyncContextValue {
  const ctx = React.useContext(OfflineSyncContext);
  if (!ctx) {
    return {
      state: "idle",
      isOnline: true,
      pendingCount: 0,
      syncNow: async () => {},
      enqueueOfflineMutation: async () => {},
      runWithBackgroundSync: async ({ action }) => {
        const res = await action();
        return { queued: false, success: res.success, data: res.data };
      },
    };
  }
  return ctx;
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5 * 60 * 1000,
            gcTime: 30 * 60 * 1000,
            refetchOnWindowFocus: false,
            networkMode: "offlineFirst",
            retry: 1,
          },
          mutations: {
            networkMode: "offlineFirst",
          },
        },
      })
  );

  const [isOnline, setIsOnline] = React.useState<boolean>(true);
  const [state, setState] = React.useState<SyncState>("idle");
  const [pendingCount, setPendingCount] = React.useState(0);
  const syncedResetTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const isFlushingRef = React.useRef(false);

  const markSyncedBriefly = React.useCallback(() => {
    setState("synced");
    if (syncedResetTimerRef.current) {
      clearTimeout(syncedResetTimerRef.current);
    }
    syncedResetTimerRef.current = setTimeout(() => {
      setState((prev) => (prev === "synced" ? "idle" : prev));
    }, 2500);
  }, []);

  const refreshQueueCount = React.useCallback(async () => {
    const q = await idbGetSyncQueue();
    setPendingCount(q.length);
    return q.length;
  }, []);

  const syncNow = React.useCallback(async () => {
    if (isFlushingRef.current) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setIsOnline(false);
      setState("offline");
      await refreshQueueCount();
      return;
    }

    const countBefore = await refreshQueueCount();
    if (countBefore === 0) return;

    isFlushingRef.current = true;
    setState("syncing");
    const result = await flushOfflineSyncQueue();
    isFlushingRef.current = false;
    setPendingCount(result.remainingCount);

    if (result.remainingCount === 0 && result.syncedCount > 0) {
      markSyncedBriefly();
      toast.success(
        `Synced ${result.syncedCount} offline ${
          result.syncedCount === 1 ? "change" : "changes"
        }.`
      );
      void queryClient.invalidateQueries();
      recordRevalidationEvent("cacheInvalidation", "offlineSyncFlush", 0);
    } else if (result.hadError) {
      setState(navigator.onLine ? "error" : "offline");
    } else {
      setState("idle");
    }
  }, [markSyncedBriefly, queryClient, refreshQueueCount]);

  React.useEffect(() => {
    queueMicrotask(() => {
      const online = navigator.onLine;
      setIsOnline(online);
      if (!online) {
        setState("offline");
      }
      void refreshQueueCount().then((cnt) => {
        if (cnt > 0 && navigator.onLine) {
          void syncNow();
        }
      });
    });

    function handleOnline() {
      setIsOnline(true);
      setState("idle");
      void syncNow();
    }

    function handleOffline() {
      setIsOnline(false);
      setState("offline");
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      if (syncedResetTimerRef.current) {
        clearTimeout(syncedResetTimerRef.current);
      }
    };
  }, [refreshQueueCount, syncNow]);

  const enqueueOfflineMutation = React.useCallback(
    async (kind: SyncMutationKind, payload: Record<string, unknown>) => {
      await idbEnqueueSyncItem({ kind, payload });
      await refreshQueueCount();
      setState(navigator.onLine ? "error" : "offline");
    },
    [refreshQueueCount]
  );

  const runWithBackgroundSync = React.useCallback(
    async <T,>({
      action,
      offlineKind,
      offlinePayload,
      onSynced,
      onQueuedOffline,
      onError,
    }: {
      action: () => Promise<{ success: boolean; data?: T; error?: string }>;
      offlineKind?: SyncMutationKind;
      offlinePayload?: Record<string, unknown>;
      onSynced?: (data: T) => void;
      onQueuedOffline?: () => void;
      onError?: (message: string) => void;
    }): Promise<{ queued: boolean; success: boolean; data?: T }> => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (offlineKind && offlinePayload) {
          await enqueueOfflineMutation(offlineKind, offlinePayload);
          onQueuedOffline?.();
          return { queued: true, success: true };
        }
        setState("offline");
        return { queued: false, success: false };
      }

      setState("syncing");
      try {
        const res = await action();
        if (res.success) {
          markSyncedBriefly();
          if (res.data !== undefined) {
            onSynced?.(res.data);
          }
          return { queued: false, success: true, data: res.data };
        }
        const msg = res.error ?? "Failed to sync changes.";
        if (offlineKind && offlinePayload && isLikelyNetworkError(new Error(msg))) {
          await enqueueOfflineMutation(offlineKind, offlinePayload);
          onQueuedOffline?.();
          return { queued: true, success: true };
        }
        setState("error");
        onError?.(msg);
        return { queued: false, success: false };
      } catch (err) {
        if (offlineKind && offlinePayload && isLikelyNetworkError(err)) {
          await enqueueOfflineMutation(offlineKind, offlinePayload);
          onQueuedOffline?.();
          return { queued: true, success: true };
        }
        setState("error");
        onError?.(err instanceof Error ? err.message : "Sync failed.");
        return { queued: false, success: false };
      }
    },
    [enqueueOfflineMutation, markSyncedBriefly]
  );

  return (
    <QueryClientProvider client={queryClient}>
      <OfflineSyncContext.Provider
        value={{
          state,
          isOnline,
          pendingCount,
          syncNow,
          enqueueOfflineMutation,
          runWithBackgroundSync,
        }}
      >
        {children}
      </OfflineSyncContext.Provider>
    </QueryClientProvider>
  );
}
