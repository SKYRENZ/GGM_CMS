export interface ReportCategoryDef {
  id: "cross-zones" | "gatherings" | "attendance";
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
  {
    id: "attendance",
    label: "Attendance",
    href: "/reports/attendance",
    description:
      "Sunday Service trends, Gathering attendance, Special Events, and attendance by Level & Church.",
  },
];
