"use server";

import fs from "node:fs/promises";
import path from "node:path";
import { requireApprovedProfile } from "@/lib/auth/session";
import type { BenchmarkRunnerReport } from "@/lib/perf/benchmark-runner-types";

export async function readLatestBenchmarkRunAction(): Promise<{
  success: boolean;
  error?: string;
  report?: BenchmarkRunnerReport;
}> {
  try {
    const profile = await requireApprovedProfile();
    if (profile.role !== "admin") {
      return {
        success: false,
        error: "Only Admin accounts can access automated benchmark results.",
      };
    }

    const reportPath = path.join(
      process.cwd(),
      ".perf-benchmarks",
      "latest-run.json"
    );

    const raw = await fs.readFile(reportPath, "utf8");
    const parsed = JSON.parse(raw) as BenchmarkRunnerReport;
    return { success: true, report: parsed };
  } catch (err) {
    const message =
      err instanceof Error && "code" in err && (err as { code?: string }).code === "ENOENT"
        ? "No local CLI benchmark report found (.perf-benchmarks/latest-run.json). Run `npm run perf:benchmark` locally or upload a CI JSON report."
        : err instanceof Error
          ? err.message
          : "Failed to read benchmark report.";
    return { success: false, error: message };
  }
}
