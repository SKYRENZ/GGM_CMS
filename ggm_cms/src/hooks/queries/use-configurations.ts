"use client";

import { fetchReportBuilderConfigAction } from "@/app/(dashboard)/reports/builder-actions";
import { useIdbCachedQuery } from "@/hooks/queries/use-cached-query";
import { IDB_CACHE_KEYS } from "@/lib/offline/idb";
import { queryKeys } from "@/lib/queries/keys";
import type { ReportBuilderConfig } from "@/lib/reports/builder-config";

export function useConfigurations(
  options: { initialData?: ReportBuilderConfig; enabled?: boolean } = {}
) {
  return useIdbCachedQuery<ReportBuilderConfig>({
    queryKey: queryKeys.configurations.reportBuilder(),
    idbKey: IDB_CACHE_KEYS.configurations,
    initialData: options.initialData,
    enabled: options.enabled ?? true,
    staleTime: 10 * 60 * 1000,
    perfName: "useConfigurations",
    supabaseCalls: 1,
    queryFn: async () => {
      const res = await fetchReportBuilderConfigAction();
      if (!res.success || !res.data) {
        throw new Error(res.error ?? "Failed to load configurations.");
      }
      return res.data;
    },
  });
}
