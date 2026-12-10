"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  createMinisterAccountAction,
  fetchMinistersAction,
  toggleMinisterStatusAction,
  updateMinisterAccountAction,
} from "@/app/(dashboard)/ministers/actions";
import { useIdbCachedQuery } from "@/hooks/queries/use-cached-query";
import { IDB_CACHE_KEYS } from "@/lib/offline/idb";
import { trackClientMutation } from "@/lib/perf/logger";
import { queryKeys } from "@/lib/queries/keys";
import type {
  CreateMinisterAccountValues,
  UpdateMinisterAccountValues,
} from "@/lib/validations/minister";
import type { UserProfile } from "@/types/auth";
import type { MinisterFilterParams, MinisterSummaryStats } from "@/types/ministers";

export interface MinistersQueryData {
  ministers: UserProfile[];
  stats: MinisterSummaryStats;
}

export function serializeMinisterFilters(filters: MinisterFilterParams): string {
  return JSON.stringify(filters);
}

export function useMinisters(
  filters: MinisterFilterParams = {},
  options: { initialData?: MinistersQueryData; enabled?: boolean } = {}
) {
  const filterKey = serializeMinisterFilters(filters);
  return useIdbCachedQuery<MinistersQueryData>({
    queryKey: queryKeys.ministers.list(filterKey),
    idbKey: `${IDB_CACHE_KEYS.ministers}:${filterKey}`,
    initialData: options.initialData,
    enabled: options.enabled ?? true,
    perfName: "useMinisters",
    supabaseCalls: 2,
    queryFn: async () => {
      const res = await fetchMinistersAction(filters);
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load ministers.");
      }
      return res.data;
    },
  });
}

export function useMinisterMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.ministers.all });
  };

  return {
    createMinister: (values: CreateMinisterAccountValues) =>
      trackClientMutation("createMinister", async () => {
        const res = await createMinisterAccountAction(values);
        if (res.success) invalidate();
        return res;
      }),
    updateMinister: (id: string, values: UpdateMinisterAccountValues) =>
      trackClientMutation("updateMinister", async () => {
        const res = await updateMinisterAccountAction(id, values);
        if (res.success) invalidate();
        return res;
      }),
    toggleStatus: (id: string, nextStatus: "Active" | "Inactive") =>
      trackClientMutation("toggleMinisterStatus", async () => {
        const res = await toggleMinisterStatusAction(id, nextStatus);
        if (res.success) invalidate();
        return res;
      }),
  };
}
