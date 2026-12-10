"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  assignPersonCrossZoneAction,
  fetchGatheringWorkspaceAction,
  removePersonFromGatheringAction,
  saveGatheringAttendanceAction,
  toggleGatheringFollowUpFlagAction,
  transferGatheringMemberAction,
} from "@/app/(dashboard)/gatherings/actions";
import { useIdbCachedQuery } from "@/hooks/queries/use-cached-query";
import { IDB_CACHE_KEYS } from "@/lib/offline/idb";
import { trackClientMutation } from "@/lib/perf/logger";
import { queryKeys } from "@/lib/queries/keys";
import type { GatheringPersonRow } from "@/types/people";

export interface GatheringWorkspaceData {
  people: GatheringPersonRow[];
  presentIds: string[];
}

export function useGatherings(
  gatheringId: string,
  date: string,
  search = "",
  options: { initialData?: GatheringWorkspaceData; enabled?: boolean } = {}
) {
  return useIdbCachedQuery<GatheringWorkspaceData>({
    queryKey: queryKeys.gatherings.workspace(gatheringId, date, search),
    idbKey: IDB_CACHE_KEYS.gatherings(gatheringId, `${date}:${search}`),
    initialData: options.initialData,
    enabled: (options.enabled ?? true) && Boolean(gatheringId),
    perfName: "useGatherings",
    supabaseCalls: 3,
    queryFn: async () => {
      const res = await fetchGatheringWorkspaceAction(gatheringId, date, search);
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load gathering workspace.");
      }
      return res.data;
    },
  });
}

export function useGatheringMutations() {
  const queryClient = useQueryClient();

  const invalidateGatherings = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.gatherings.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });
  };

  return {
    saveAttendance: (gatheringId: string, date: string, presentIds: string[]) =>
      trackClientMutation("saveGatheringAttendance", async () => {
        const res = await saveGatheringAttendanceAction(
          gatheringId,
          date,
          presentIds
        );
        if (res.success) invalidateGatherings();
        return res;
      }),
    toggleFollowUp: (
      ...args: Parameters<typeof toggleGatheringFollowUpFlagAction>
    ) =>
      trackClientMutation("toggleGatheringFollowUp", async () => {
        const res = await toggleGatheringFollowUpFlagAction(...args);
        if (res.success) invalidateGatherings();
        return res;
      }),
    assignCrossZone: (
      ...args: Parameters<typeof assignPersonCrossZoneAction>
    ) =>
      trackClientMutation("assignPersonCrossZone", async () => {
        const res = await assignPersonCrossZoneAction(...args);
        if (res.success) {
          invalidateGatherings();
          void queryClient.invalidateQueries({ queryKey: queryKeys.people.all });
        }
        return res;
      }),
    transferMember: (
      input: Parameters<typeof transferGatheringMemberAction>[0]
    ) =>
      trackClientMutation("transferGatheringMember", async () => {
        const res = await transferGatheringMemberAction(input);
        if (res.success) invalidateGatherings();
        return res;
      }),
    removeMember: (gatheringId: string, personId: string) =>
      trackClientMutation("removeGatheringMember", async () => {
        const res = await removePersonFromGatheringAction(gatheringId, personId);
        if (res.success) invalidateGatherings();
        return res;
      }),
  };
}
