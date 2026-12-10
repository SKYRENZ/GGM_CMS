"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  assignCrossZoneLeaderAction,
  createChurchAction,
  createCrossZoneAction,
  fetchChurchesWithZonesAction,
  updateChurchAction,
  updateCrossZoneAction,
} from "@/app/(dashboard)/cross-zones/actions";
import { useIdbCachedQuery } from "@/hooks/queries/use-cached-query";
import { IDB_CACHE_KEYS } from "@/lib/offline/idb";
import { trackClientMutation } from "@/lib/perf/logger";
import { queryKeys } from "@/lib/queries/keys";
import type { SatelliteChurchWithZones } from "@/types/people";

export function useCrossZones(
  options: {
    initialData?: SatelliteChurchWithZones[];
    enabled?: boolean;
  } = {}
) {
  return useIdbCachedQuery<SatelliteChurchWithZones[]>({
    queryKey: queryKeys.crossZones.churchesWithZones(),
    idbKey: IDB_CACHE_KEYS.crossZones,
    initialData: options.initialData,
    enabled: options.enabled ?? true,
    staleTime: 5 * 60 * 1000,
    perfName: "useCrossZones",
    supabaseCalls: 2,
    queryFn: async () => {
      const res = await fetchChurchesWithZonesAction();
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load Cross Zones.");
      }
      return res.data;
    },
  });
}

export function useCrossZoneMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.crossZones.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.people.all });
  };

  return {
    createChurch: (input: Parameters<typeof createChurchAction>[0]) =>
      trackClientMutation("createChurch", async () => {
        const res = await createChurchAction(input);
        if (res.success) invalidate();
        return res;
      }),
    updateChurch: (
      id: string,
      input: Parameters<typeof updateChurchAction>[1]
    ) =>
      trackClientMutation("updateChurch", async () => {
        const res = await updateChurchAction(id, input);
        if (res.success) invalidate();
        return res;
      }),
    createCrossZone: (input: Parameters<typeof createCrossZoneAction>[0]) =>
      trackClientMutation("createCrossZone", async () => {
        const res = await createCrossZoneAction(input);
        if (res.success) invalidate();
        return res;
      }),
    updateCrossZone: (
      id: string,
      input: Parameters<typeof updateCrossZoneAction>[1]
    ) =>
      trackClientMutation("updateCrossZone", async () => {
        const res = await updateCrossZoneAction(id, input);
        if (res.success) invalidate();
        return res;
      }),
    assignLeader: (crossZoneId: string, leaderId: string | null) =>
      trackClientMutation("assignCrossZoneLeader", async () => {
        const res = await assignCrossZoneLeaderAction(crossZoneId, leaderId);
        if (res.success) invalidate();
        return res;
      }),
  };
}
