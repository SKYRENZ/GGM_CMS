export interface ReportCategoryDef {
  id: "cross-zones" | "gatherings";
  label: string;
  href: string;
  description: string;
}

export const REPORT_CATEGORIES: readonly ReportCategoryDef[] = [
  {
    id: "cross-zones",
    label: "Cross Zones",
    href: "/reports/cross-zones",
    description:
      "Ministry action steps, Monthly Summary submissions, spiritual progress, and Cross Zone growth.",
  },
  {
    id: "gatherings",
    label: "Gatherings",
    href: "/reports/gatherings",
    description:
      "Gathering attendance, first-time & returning attendees, trends, and Cross Zone conversion.",
  },
];
