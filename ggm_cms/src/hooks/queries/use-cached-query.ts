"use client";

import * as React from "react";
import {
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseQueryResult,
} from "@tanstack/react-query";
import { idbGetCache, idbSetCache } from "@/lib/offline/idb";
import { recordCacheAccess, trackClientQuery } from "@/lib/perf/logger";

export interface UseIdbCachedQueryOptions<TData> {
  queryKey: QueryKey;
  idbKey: string;
  queryFn: () => Promise<TData>;
  initialData?: TData;
  staleTime?: number;
  enabled?: boolean;
  perfName: string;
  supabaseCalls?: number;
}

/**
 * Shared TanStack Query hook with IndexedDB persistence, instant local cache
 * hydration on client navigation, and performance/cache-hit instrumentation.
 */
export function useIdbCachedQuery<TData>({
  queryKey,
  idbKey,
  queryFn,
  initialData,
  staleTime = 2 * 60 * 1000,
  enabled = true,
  perfName,
  supabaseCalls = 1,
}: UseIdbCachedQueryOptions<TData>): UseQueryResult<TData, Error> {
  const queryClient = useQueryClient();
  const hydratedRef = React.useRef<string | null>(null);

  // Seed IndexedDB when SSR initialData is provided.
  React.useEffect(() => {
    if (initialData !== undefined) {
      void idbSetCache(idbKey, initialData);
    }
  }, [idbKey, initialData]);

  // Hydrate TanStack Query cache from IndexedDB immediately if no in-memory data exists yet.
  React.useEffect(() => {
    if (!enabled || initialData !== undefined) return;
    if (hydratedRef.current === idbKey) return;
    hydratedRef.current = idbKey;

    const existing = queryClient.getQueryData<TData>(queryKey);
    if (existing !== undefined) {
      recordCacheAccess(true, perfName);
      return;
    }

    let cancelled = false;
    void idbGetCache<TData>(idbKey).then((cached) => {
      if (cancelled) return;
      if (cached?.data !== undefined) {
        recordCacheAccess(true, `${perfName}:idb`);
        if (queryClient.getQueryData<TData>(queryKey) === undefined) {
          queryClient.setQueryData(queryKey, cached.data, {
            updatedAt: cached.updatedAt,
          });
        }
      } else {
        recordCacheAccess(false, perfName);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, idbKey, initialData, perfName, queryClient, queryKey]);

  return useQuery<TData, Error>({
    queryKey,
    enabled,
    initialData,
    staleTime,
    queryFn: async () => {
      const data = await trackClientQuery(perfName, queryFn, { supabaseCalls });
      void idbSetCache(idbKey, data);
      return data;
    },
  });
}
