"use client";

import * as React from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import {
  recordRevalidationEvent,
  registerRealtimeConnection,
  unregisterRealtimeConnection,
} from "@/lib/perf/logger";

interface UseRealtimeTableSyncOptions {
  channelName: string;
  tables: readonly string[];
  onSync?: () => void | Promise<void>;
  invalidateQueryKeys?: readonly QueryKey[];
  statusMessage?: string;
  debounceMs?: number;
  enabled?: boolean;
}

/**
 * Subscribes to Supabase Realtime postgres_changes for the given tables,
 * debounces rapid bursts (e.g. bulk updates), and triggers `onSync` to
 * refresh cached/server-backed data without polling.
 */
export function useRealtimeTableSync({
  channelName,
  tables,
  onSync,
  invalidateQueryKeys,
  statusMessage = "Updated",
  debounceMs = 500,
  enabled = true,
}: UseRealtimeTableSyncOptions): { recentUpdateLabel: string | null } {
  const queryClient = useQueryClient();
  const onSyncRef = React.useRef(onSync);
  React.useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);
  const invalidateKeysRef = React.useRef(invalidateQueryKeys);
  React.useEffect(() => {
    invalidateKeysRef.current = invalidateQueryKeys;
  }, [invalidateQueryKeys]);

  const [recentUpdateLabel, setRecentUpdateLabel] = React.useState<
    string | null
  >(null);

  const tablesKey = tables.join(",");

  React.useEffect(() => {
    if (!enabled || tables.length === 0) return;

    let supabase: ReturnType<typeof createClient>;
    try {
      supabase = createClient();
    } catch {
      return;
    }

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let labelTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const syncStart = performance.now();
        const keys = invalidateKeysRef.current;
        if (keys && keys.length > 0) {
          for (const key of keys) {
            void queryClient.invalidateQueries({ queryKey: key });
          }
          recordRevalidationEvent("cacheInvalidation", channelName, 0);
        }
        void Promise.resolve(onSyncRef.current?.()).then(() => {
          recordRevalidationEvent(
            "realtimeRefresh",
            channelName,
            performance.now() - syncStart
          );
          setRecentUpdateLabel(statusMessage);
          if (labelTimer) clearTimeout(labelTimer);
          labelTimer = setTimeout(() => {
            setRecentUpdateLabel(null);
          }, 3500);
        });
      }, debounceMs);
    };

    const channel = supabase.channel(channelName);
    for (const table of tables) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        triggerSync
      );
    }

    channel.subscribe();
    registerRealtimeConnection(channelName);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      if (labelTimer) clearTimeout(labelTimer);
      unregisterRealtimeConnection(channelName);
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName, tablesKey, statusMessage, debounceMs, enabled]);

  return { recentUpdateLabel };
}
