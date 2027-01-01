export const queryKeys = {
  people: {
    all: ["people"] as const,
    list: (scopeKey: string) => ["people", "list", scopeKey] as const,
    actionSteps: (scopeKey: string) => ["people", "actionSteps", scopeKey] as const,
    monthlySummaries: (crossZone: string) =>
      ["people", "monthlySummaries", crossZone] as const,
    journey: (personId: string) => ["people", "journey", personId] as const,
  },
  crossZones: {
    all: ["crossZones"] as const,
    churchesWithZones: () => ["crossZones", "churchesWithZones"] as const,
    leaderCandidates: () => ["crossZones", "leaderCandidates"] as const,
  },
  gatherings: {
    all: ["gatherings"] as const,
    workspace: (gatheringId: string, date: string, search = "") =>
      ["gatherings", "workspace", gatheringId, date, search] as const,
    notes: (gatheringId: string) => ["gatherings", "notes", gatheringId] as const,
  },
  ministers: {
    all: ["ministers"] as const,
    list: (filterKey: string) => ["ministers", "list", filterKey] as const,
  },
  attendance: {
    all: ["attendance"] as const,
    events: () => ["attendance", "events"] as const,
    records: (eventId: string) => ["attendance", "records", eventId] as const,
  },
  reports: {
    all: ["reports"] as const,
    dashboard: (filterKey: string) => ["reports", "dashboard", filterKey] as const,
    attendance: (year: number, month: number) =>
      ["reports", "attendance", year, month] as const,
    gatherings: (filterKey: string) =>
      ["reports", "gatherings", filterKey] as const,
  },
  configurations: {
    all: ["configurations"] as const,
    reportBuilder: () => ["configurations", "reportBuilder"] as const,
  },
  calendar: {
    all: ["calendar"] as const,
    month: (year: number, month: number, scopeKey = "default") =>
      ["calendar", "month", scopeKey, year, month] as const,
  },
  utilities: {
    all: ["utilities"] as const,
    inventory: (scopeKey = "default") =>
      ["utilities", "inventory", scopeKey] as const,
    carScheduling: (year: number, month: number, scopeKey = "default") =>
      ["utilities", "car-scheduling", scopeKey, year, month] as const,
  },
} as const;
