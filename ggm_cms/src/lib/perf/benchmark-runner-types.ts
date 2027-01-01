export interface BenchmarkModuleDefinition {
  id: string;
  label: string;
  route: string;
  searchSelector?: string;
  searchTerm?: string;
  filterSelector?: string;
}

export const BENCHMARK_MODULES: readonly BenchmarkModuleDefinition[] = [
  { id: "dashboard", label: "Dashboard", route: "/" },
  {
    id: "cross-zones",
    label: "Cross Zones",
    route: "/cross-zones",
    searchSelector: 'input[placeholder*="Search"]',
    searchTerm: "Juan",
  },
  {
    id: "church-levels",
    label: "Church Levels",
    route: "/church-levels",
    searchSelector: 'input[placeholder*="Search"]',
    searchTerm: "Youth",
  },
  { id: "attendance", label: "Attendance", route: "/attendance" },
  { id: "calendar", label: "Calendar", route: "/calendar" },
  {
    id: "ministers",
    label: "Ministers",
    route: "/ministers",
    searchSelector: 'input[placeholder*="Search"]',
    searchTerm: "Pastor",
  },
  { id: "reports", label: "Reports", route: "/reports/cross-zones" },
  { id: "report-builder", label: "Report Builder", route: "/reports/builder" },
  {
    id: "inventory",
    label: "Inventory",
    route: "/utilities/inventory",
    searchSelector: 'input[placeholder*="Search"]',
    searchTerm: "Chair",
  },
  {
    id: "car-scheduling",
    label: "Car Scheduling",
    route: "/utilities/car-scheduling",
  },
  { id: "settings", label: "Settings", route: "/settings" },
] as const;

export interface RunnerModuleResult {
  moduleId: string;
  label: string;
  route: string;
  status: "passed" | "failed";
  error?: string;
  coldLoadMs: number | null;
  warmMedianMs: number | null;
  warmP95Ms: number | null;
  warmWorstMs: number | null;
  searchMedianMs: number | null;
  jsTransferredKb: number | null;
  assetTransferredKb: number | null;
  sampleCount: number;
}

export interface RunnerPhaseResult {
  phaseId: number;
  phaseName: string;
  module: string;
  operation: string;
  metricName: string;
  metricUnit: string;
  value: number | null;
  median: number | null;
  p95: number | null;
  worst: number | null;
  sampleCount: number;
  route?: string;
}

export interface BenchmarkRunnerReport {
  runId: string;
  mode: "read-only";
  environment: string;
  viewport: string;
  buildSha: string;
  timestamp: string;
  samplesPerModule: number;
  selectedPhases: number[];
  modules: RunnerModuleResult[];
  phaseMetrics: RunnerPhaseResult[];
  failedTests: Array<{ moduleId: string; route: string; error: string }>;
}
