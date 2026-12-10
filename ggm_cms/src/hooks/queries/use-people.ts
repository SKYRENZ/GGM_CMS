"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  createPersonAction,
  deletePersonAction,
  fetchMonthlySummariesAction,
  fetchPeopleAction,
  saveMonthlySummaryAction,
  updatePersonAction,
} from "@/app/(dashboard)/cross-zones/actions";
import { useSyncStatus } from "@/components/providers/query-provider";
import { useIdbCachedQuery } from "@/hooks/queries/use-cached-query";
import { IDB_CACHE_KEYS } from "@/lib/offline/idb";
import { trackClientMutation } from "@/lib/perf/logger";
import { queryKeys } from "@/lib/queries/keys";
import type { PersonFormValues } from "@/lib/validations/person";
import type {
  CrossZone,
  CrossZoneMonthlySummary,
  PeopleFilterParams,
  Person,
} from "@/types/people";

export interface PeopleQueryData {
  people: Person[];
  totalCount: number;
  limit: number;
  offset: number;
  counts: Record<CrossZone, number>;
}

export function serializePeopleFilters(filters: PeopleFilterParams): string {
  return JSON.stringify({
    cross_zone: filters.cross_zone ?? "All",
    level: filters.level ?? "all",
    status: filters.status ?? "all",
    action_step: filters.action_step ?? "all",
    search: filters.search ?? "",
    limit: filters.limit ?? 50,
    offset: filters.offset ?? 0,
  });
}

export function usePeople(
  filters: PeopleFilterParams,
  options: { initialData?: PeopleQueryData; enabled?: boolean } = {}
) {
  const scopeKey = serializePeopleFilters(filters);
  return useIdbCachedQuery<PeopleQueryData>({
    queryKey: queryKeys.people.list(scopeKey),
    idbKey: IDB_CACHE_KEYS.people(scopeKey),
    initialData: options.initialData,
    enabled: options.enabled ?? true,
    perfName: "usePeople",
    supabaseCalls: 2,
    queryFn: async () => {
      const res = await fetchPeopleAction(filters);
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load people.");
      }
      return res.data;
    },
  });
}

export function useMonthlySummaries(
  crossZone: CrossZone,
  options: { initialData?: CrossZoneMonthlySummary[]; enabled?: boolean } = {}
) {
  return useIdbCachedQuery<CrossZoneMonthlySummary[]>({
    queryKey: queryKeys.people.monthlySummaries(crossZone),
    idbKey: `people:monthly_summaries:${crossZone}`,
    initialData: options.initialData,
    enabled: options.enabled ?? true,
    perfName: "useMonthlySummaries",
    supabaseCalls: 1,
    queryFn: async () => {
      const res = await fetchMonthlySummariesAction(crossZone);
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load monthly summaries.");
      }
      return res.data;
    },
  });
}

export function usePeopleMutations() {
  const queryClient = useQueryClient();
  const { runWithBackgroundSync } = useSyncStatus();

  async function createPerson(values: PersonFormValues) {
    return trackClientMutation(
      "createPerson",
      () =>
        runWithBackgroundSync({
          action: () => createPersonAction(values),
          offlineKind: "person_create",
          offlinePayload: { values: values as unknown as Record<string, unknown> },
          onSynced: () => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.people.all });
          },
        }),
      { supabaseCalls: 2 }
    );
  }

  async function updatePerson(id: string, values: PersonFormValues) {
    return trackClientMutation(
      "updatePerson",
      () =>
        runWithBackgroundSync({
          action: () => updatePersonAction(id, values),
          offlineKind: "person_update",
          offlinePayload: {
            id,
            values: values as unknown as Record<string, unknown>,
          },
          onSynced: () => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.people.all });
          },
        }),
      { supabaseCalls: 2 }
    );
  }

  async function deletePerson(id: string) {
    return trackClientMutation(
      "deletePerson",
      async () => {
        const res = await deletePersonAction(id);
        if (res.success) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.people.all });
        }
        return res;
      },
      { supabaseCalls: 1 }
    );
  }

  async function saveMonthlySummary(
    input: Parameters<typeof saveMonthlySummaryAction>[0]
  ) {
    return trackClientMutation(
      "saveMonthlySummary",
      () =>
        runWithBackgroundSync({
          action: () => saveMonthlySummaryAction(input),
          offlineKind: "monthly_summary_submit",
          offlinePayload: input as unknown as Record<string, unknown>,
          onSynced: () => {
            void queryClient.invalidateQueries({
              queryKey: queryKeys.people.monthlySummaries(input.cross_zone),
            });
          },
        }),
      { supabaseCalls: 2 }
    );
  }

  return {
    createPerson,
    updatePerson,
    deletePerson,
    saveMonthlySummary,
  };
}
