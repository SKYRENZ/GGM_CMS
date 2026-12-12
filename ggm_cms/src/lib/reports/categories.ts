export interface ReportCategoryDef {
  id: "cross-zones" | "gatherings" | "attendance" | "builder";
  label: string;
  href: string;
  description: string;
  adminOnly?: boolean;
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
    label: "Church Levels",
    href: "/reports/church-levels",
    description:
      "Church level ministry metrics, conversion trends, and Cross Zone follow-ups.",
  },
  {
    id: "attendance",
    label: "Attendance",
    href: "/reports/attendance",
    description:
      "Sunday Service trends, Gathering attendance, Special Events, and attendance by Level & Church.",
  },
  {
    id: "builder",
    label: "Report Builder",
    href: "/reports/builder",
    description:
      "Visual drag-and-drop dashboard builder for custom metrics, charts, and saved reports.",
    adminOnly: true,
  },
];
