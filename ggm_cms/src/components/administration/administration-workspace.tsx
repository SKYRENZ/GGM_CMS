"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  Building2,
  Eye,
  History,
  LayoutTemplate,
  MapPin,
  QrCode,
  Shield,
  Upload,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { UsersManagement } from "@/components/users/users-management";
import { ChurchManagementContent } from "@/components/cross-zones/church-management-modal";
import { BulkImportWizard } from "@/components/bulk-import/bulk-import-wizard";
import { AuditLogsWorkspace } from "@/components/audit-logs/audit-logs-workspace";
import { PerformanceMonitor } from "@/components/administration/performance-monitor";
import { QrManagement } from "@/components/administration/qr-management";
import { ReportBuilder } from "@/components/administration/report-builder";
import { RolePreviewPanel } from "@/components/settings/role-preview-panel";
import { cn } from "@/lib/utils";
import type { AuditLog, UserRole } from "@/types/auth";

export type AdminSectionId =
  | "users"
  | "churches"
  | "cross-zones"
  | "bulk-import"
  | "audit-logs"
  | "report-builder"
  | "qr-management"
  | "performance-monitor"
  | "view-as-user";

interface AdministrationWorkspaceProps {
  userRole: UserRole;
  currentUserId: string;
  initialLogs: AuditLog[];
  pendingUsersCount: number;
  embedded?: boolean;
}

export function AdministrationWorkspace({
  userRole,
  currentUserId,
  initialLogs,
  pendingUsersCount,
  embedded = false,
}: AdministrationWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isAdmin = userRole === "admin";

  const sections = React.useMemo(
    () =>
      [
        ...(isAdmin
          ? [
              {
                id: "users" as const,
                label: "Accounts & Roles",
                icon: Users,
                badge: pendingUsersCount,
              },
            ]
          : []),
        {
          id: "churches" as const,
          label: "Churches",
          icon: Building2,
          badge: 0,
        },
        {
          id: "cross-zones" as const,
          label: "Cross Zones",
          icon: MapPin,
          badge: 0,
        },
        {
          id: "bulk-import" as const,
          label: "Bulk Import",
          icon: Upload,
          badge: 0,
        },
        {
          id: "audit-logs" as const,
          label: "Audit Logs",
          icon: History,
          badge: 0,
        },
        ...(isAdmin
          ? [
              {
                id: "report-builder" as const,
                label: "Report Builder",
                icon: LayoutTemplate,
                badge: 0,
              },
              {
                id: "qr-management" as const,
                label: "QR Management",
                icon: QrCode,
                badge: 0,
              },
              {
                id: "performance-monitor" as const,
                label: "Performance Monitor",
                icon: Activity,
                badge: 0,
              },
              {
                id: "view-as-user" as const,
                label: "View as User",
                icon: Eye,
                badge: 0,
              },
            ]
          : []),
      ] as const,
    [isAdmin, pendingUsersCount]
  );

  const tabParam = searchParams.get("tab") as AdminSectionId | null;
  const defaultTab = sections[0]?.id ?? "churches";
  const resolvedTab =
    tabParam && sections.some((s) => s.id === tabParam) ? tabParam : defaultTab;

  const [activeTab, setActiveTab] = React.useState<AdminSectionId>(resolvedTab);

  function handleSelectTab(tab: AdminSectionId) {
    setActiveTab(tab);
    const params = new URLSearchParams(searchParams.toString());
    if (embedded) {
      params.set("section", "administration");
    }
    params.set("tab", tab);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div className={cn("space-y-5", !embedded && "mx-auto max-w-7xl")}>
      {/* Page Header (standalone only) */}
      {!embedded && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl">
              <Shield className="h-5 w-5 text-primary" />
              Administration
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              System management, church structure, bulk data tools, and audit
              history.
            </p>
          </div>
          <Badge variant="outline" className="w-fit capitalize">
            {userRole} Access
          </Badge>
        </div>
      )}

      {/* Section Navigation Tabs */}
      <div
        className="flex items-center gap-2 overflow-x-auto border-b border-border pb-2"
        role="tablist"
        aria-label="Administration Sections"
      >
        {sections.map((section) => {
          const Icon = section.icon;
          const isActive = activeTab === section.id;
          return (
            <button
              key={section.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSelectTab(section.id)}
              className={cn(
                "inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors sm:text-sm",
                isActive
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{section.label}</span>
              {section.badge > 0 && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none",
                    isActive
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                  )}
                >
                  {section.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Section Content */}
      <div>
        {activeTab === "users" && isAdmin && (
          <UsersManagement currentAdminId={currentUserId} />
        )}

        {activeTab === "churches" && (
          <Card>
            <CardContent className="p-4 sm:p-6">
              <ChurchManagementContent activeSection="churches" />
            </CardContent>
          </Card>
        )}

        {activeTab === "cross-zones" && (
          <Card>
            <CardContent className="p-4 sm:p-6">
              <ChurchManagementContent activeSection="zones" />
            </CardContent>
          </Card>
        )}

        {activeTab === "bulk-import" && <BulkImportWizard />}

        {activeTab === "audit-logs" && (
          <AuditLogsWorkspace initialLogs={initialLogs} />
        )}

        {activeTab === "report-builder" && isAdmin && <ReportBuilder />}

        {activeTab === "qr-management" && isAdmin && <QrManagement />}

        {activeTab === "performance-monitor" && isAdmin && (
          <PerformanceMonitor />
        )}
        {activeTab === "view-as-user" && isAdmin && <RolePreviewPanel />}
      </div>
    </div>
  );
}
