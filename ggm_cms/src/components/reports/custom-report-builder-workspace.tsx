"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Columns2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FolderPlus,
  GripVertical,
  LayoutDashboard,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  fetchSpecialEventsForScopeAuditAction,
  resetReportPageToDefaultAction,
  runSingleBuilderWidgetAction,
  runWidgetsForTargetAction,
  saveReportEngineConfigAction,
  updateLegacyEventScopeAction,
  type LegacyEventScopeAuditItem,
} from "@/app/(dashboard)/reports/custom-builder-actions";
import { BuilderWidgetRenderer } from "@/components/reports/builder-widget-renderer";
import { DynamicReportSections } from "@/components/reports/dynamic-report-sections";
import { SystemWidgetPreviewCard } from "@/components/reports/system-widget-preview-renderer";
import {
  resolveWidgetPreviewResult,
  toBuilderWidgetConfig,
} from "@/lib/reports/sample-preview-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BUILDER_DATA_SOURCES,
  BUILDER_GROUP_BY_OPTIONS,
  BUILDER_VISUALIZATIONS,
  type BuilderDataSource,
  type BuilderGroupBy,
  type BuilderVisualization,
  type BuilderWidgetFilters,
  type BuilderWidgetResult,
} from "@/lib/reports/custom-builder-types";
import {
  REPORT_REGISTRY,
  REPORT_VISIBILITY_ROLES,
  WIDGET_CLICK_ACTIONS,
  WIDGET_COLOR_THEMES,
  type ReportEngineConfig,
  type ReportPageConfig,
  type ReportSectionConfig,
  type ReportVisibilityRole,
  type UnifiedReportWidgetConfig,
  type WidgetClickAction,
  type WidgetColorTheme,
} from "@/lib/reports/report-registry";
import type { UserRole } from "@/types/auth";
import { cn } from "@/lib/utils";
import {
  ATTENDANCE_GATHERING_LEVELS,
  SPECIAL_EVENT_SCOPES,
  SPECIAL_EVENT_TYPES,
  type SpecialEventScope,
} from "@/types/attendance";
import { ACTION_STEPS } from "@/types/people";

interface CustomReportBuilderWorkspaceProps {
  initialConfig: ReportEngineConfig;
  initialResults: Record<string, BuilderWidgetResult>;
  churches: string[];
  crossZones: string[];
}

const MONTH_OPTIONS = [
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

const EVENT_SCOPE_LABELS: Record<SpecialEventScope, string> = {
  "Church-wide": "Church-wide",
  Church: "Satellite Church",
  "Cross Zone": "Cross Zone",
  "Church Level": "Church Level",
};

function getDefaultEventScopesForReport(
  reportId: string,
  dataSource: BuilderDataSource
): SpecialEventScope[] | undefined {
  if (dataSource !== "Attendance") return undefined;
  if (reportId === "cross-zones") return ["Cross Zone"];
  if (reportId === "church-levels") return ["Church Level"];
  return undefined;
}

const EVENT_TYPE_FILTER_OPTIONS = [
  "Sunday Service",
  "Gathering",
  ...SPECIAL_EVENT_TYPES.filter((t) => t !== "Other"),
];

export function CustomReportBuilderWorkspace({
  initialConfig,
  initialResults,
  churches,
  crossZones,
}: CustomReportBuilderWorkspaceProps) {
  const router = useRouter();
  const registeredReports = React.useMemo(
    () => Object.values(REPORT_REGISTRY),
    []
  );

  const [config, setConfig] = React.useState<ReportEngineConfig>(initialConfig);
  const [activeReportId, setActiveReportId] = React.useState<string>(
    registeredReports[0]?.id ?? "cross-zones"
  );
  const [resultsByWidgetId, setResultsByWidgetId] =
    React.useState<Record<string, BuilderWidgetResult>>(initialResults);
  const [isSaving, setIsSaving] = React.useState(false);
  const [isResetting, setIsResetting] = React.useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = React.useState(false);

  // WYSIWYG Preview states
  const [isPreviewLayoutMode, setIsPreviewLayoutMode] = React.useState(false);
  const [previewAsRole, setPreviewAsRole] =
    React.useState<ReportVisibilityRole>("Admin");
  const [previewWidget, setPreviewWidget] =
    React.useState<UnifiedReportWidgetConfig | null>(null);
  const [previewSection, setPreviewSection] =
    React.useState<ReportSectionConfig | null>(null);

  // Drag-and-drop state
  const [draggedWidgetId, setDraggedWidgetId] = React.useState<string | null>(
    null
  );
  const [dragOverWidgetId, setDragOverWidgetId] = React.useState<string | null>(
    null
  );

  // Section Modal (Add / Edit)
  const [isSectionModalOpen, setIsSectionModalOpen] = React.useState(false);
  const [editingSectionId, setEditingSectionId] = React.useState<string | null>(
    null
  );
  const [secTitle, setSecTitle] = React.useState("");
  const [secColumns, setSecColumns] = React.useState<1 | 2 | 3 | 4>(3);
  const [secVisible, setSecVisible] = React.useState(true);
  const [secRoles, setSecRoles] = React.useState<ReportVisibilityRole[]>([
    "Admin",
    "Pastor",
    "Head Leader",
    "Leader",
  ]);

  // Widget Modal (Add / Edit)
  const [isWidgetModalOpen, setIsWidgetModalOpen] = React.useState(false);
  const [editingWidgetId, setEditingWidgetId] = React.useState<string | null>(
    null
  );
  const [editingWidgetIsSystem, setEditingWidgetIsSystem] =
    React.useState(false);
  const [wTitle, setWTitle] = React.useState("");
  const [wDescription, setWDescription] = React.useState("");
  const [wReportId, setWReportId] = React.useState<string>("cross-zones");
  const [wSectionId, setWSectionId] = React.useState<string>("");
  const [wSource, setWSource] = React.useState<BuilderDataSource>("Attendance");
  const [wChartType, setWChartType] =
    React.useState<BuilderVisualization>("Metric Card");
  const [wColorTheme, setWColorTheme] =
    React.useState<WidgetColorTheme>("default");
  const [wDrillDown, setWDrillDown] = React.useState(true);
  const [wClickAction, setWClickAction] =
    React.useState<WidgetClickAction>("drilldown");
  const [wGroupBy, setWGroupBy] = React.useState<BuilderGroupBy>("None");
  const [wSpan, setWSpan] = React.useState<1 | 2 | 3>(1);
  const [wRoles, setWRoles] = React.useState<ReportVisibilityRole[]>([
    "Admin",
    "Pastor",
    "Head Leader",
    "Leader",
  ]);
  const [wFilters, setWFilters] = React.useState<BuilderWidgetFilters>({});

  // Admin-only Legacy / Special Event Scope Audit modal
  const [isScopeAuditOpen, setIsScopeAuditOpen] = React.useState(false);
  const [auditEvents, setAuditEvents] = React.useState<
    LegacyEventScopeAuditItem[]
  >([]);
  const [isLoadingAudit, setIsLoadingAudit] = React.useState(false);
  const [savingAuditEventId, setSavingAuditEventId] = React.useState<
    string | null
  >(null);
  const [auditDrafts, setAuditDrafts] = React.useState<
    Record<string, { scope: SpecialEventScope; owner: string }>
  >({});

  async function openScopeAuditModal() {
    setIsScopeAuditOpen(true);
    setIsLoadingAudit(true);
    try {
      const res = await fetchSpecialEventsForScopeAuditAction();
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load special events.");
        return;
      }
      setAuditEvents(res.data);
      const drafts: Record<
        string,
        { scope: SpecialEventScope; owner: string }
      > = {};
      for (const ev of res.data) {
        drafts[ev.id] = {
          scope: ev.event_scope ?? "Church-wide",
          owner: ev.event_owner ?? "",
        };
      }
      setAuditDrafts(drafts);
    } finally {
      setIsLoadingAudit(false);
    }
  }

  async function handleSaveAuditEvent(eventId: string) {
    const draft = auditDrafts[eventId];
    if (!draft) return;
    setSavingAuditEventId(eventId);
    try {
      const res = await updateLegacyEventScopeAction({
        eventId,
        eventScope: draft.scope,
        eventOwner: draft.scope === "Church-wide" ? "All Churches" : draft.owner,
      });
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to update event scope.");
        return;
      }
      setAuditEvents((prev) =>
        prev.map((ev) => (ev.id === eventId ? res.data! : ev))
      );
      const customWidgets = activePage.widgets.filter(
        (w) => !w.isSystem && w.visible
      );
      if (customWidgets.length > 0) {
        const refreshed = await runWidgetsForTargetAction(customWidgets);
        if (refreshed.success && refreshed.data) {
          setResultsByWidgetId((prev) => ({ ...prev, ...refreshed.data }));
        }
      }
      router.refresh();
      toast.success(`Updated scope for "${res.data.title}".`);
    } finally {
      setSavingAuditEventId(null);
    }
  }

  const activeRegistry =
    REPORT_REGISTRY[activeReportId] ?? registeredReports[0]!;
  const activePage = config.pages[activeReportId] ?? {
    reportId: activeReportId,
    sections: [],
    widgets: [],
  };

  const modalReportSections =
    config.pages[wReportId]?.sections ?? activePage.sections;

  function updateActivePage(
    updater: (page: typeof activePage) => typeof activePage
  ) {
    setConfig((prev) => {
      const current = prev.pages[activeReportId] ?? activePage;
      return {
        ...prev,
        pages: {
          ...prev.pages,
          [activeReportId]: updater(current),
        },
      };
    });
    setHasUnsavedChanges(true);
  }

  function openAddSectionModal() {
    setEditingSectionId(null);
    setSecTitle("");
    setSecColumns(3);
    setSecVisible(true);
    setSecRoles(["Admin", "Pastor", "Head Leader", "Leader"]);
    setIsSectionModalOpen(true);
  }

  function openEditSectionModal(sec: ReportSectionConfig) {
    setEditingSectionId(sec.id);
    setSecTitle(sec.title);
    setSecColumns(sec.columns);
    setSecVisible(sec.visible);
    setSecRoles(sec.visibleToRoles);
    setIsSectionModalOpen(true);
  }

  function handleSaveSectionModal(e: React.FormEvent) {
    e.preventDefault();
    if (!secTitle.trim()) {
      toast.error("Section title is required.");
      return;
    }
    updateActivePage((page) => {
      if (editingSectionId) {
        return {
          ...page,
          sections: page.sections.map((s) =>
            s.id === editingSectionId
              ? {
                  ...s,
                  title: secTitle.trim(),
                  columns: secColumns,
                  visible: secVisible,
                  visibleToRoles: secRoles,
                }
              : s
          ),
        };
      }
      const newSection: ReportSectionConfig = {
        id: `sec-${Date.now()}`,
        title: secTitle.trim(),
        columns: secColumns,
        visible: secVisible,
        order: page.sections.length,
        visibleToRoles: secRoles,
        isSystem: false,
      };
      return {
        ...page,
        sections: [...page.sections, newSection],
      };
    });
    setIsSectionModalOpen(false);
  }

  function handleDeleteCustomSection(sectionId: string) {
    updateActivePage((page) => {
      const fallbackSecId = page.sections.find((s) => s.id !== sectionId)?.id;
      return {
        ...page,
        sections: page.sections
          .filter((s) => s.id !== sectionId)
          .map((s, idx) => ({ ...s, order: idx })),
        widgets: fallbackSecId
          ? page.widgets.map((w) =>
              w.sectionId === sectionId ? { ...w, sectionId: fallbackSecId } : w
            )
          : page.widgets,
      };
    });
  }

  function handleMoveSection(sectionId: string, direction: -1 | 1) {
    updateActivePage((page) => {
      const list = [...page.sections].sort((a, b) => a.order - b.order);
      const idx = list.findIndex((s) => s.id === sectionId);
      const nextIdx = idx + direction;
      if (idx < 0 || nextIdx < 0 || nextIdx >= list.length) return page;
      const [moved] = list.splice(idx, 1);
      list.splice(nextIdx, 0, moved!);
      return {
        ...page,
        sections: list.map((s, i) => ({ ...s, order: i })),
      };
    });
  }

  function openAddWidgetModal(defaultSectionId?: string) {
    setEditingWidgetId(null);
    setEditingWidgetIsSystem(false);
    setWTitle("");
    setWDescription("");
    setWReportId(activeReportId);
    setWSectionId(defaultSectionId ?? activePage.sections[0]?.id ?? "");
    setWSource("Attendance");
    setWChartType("Metric Card");
    setWColorTheme("default");
    setWDrillDown(true);
    setWClickAction("drilldown");
    setWGroupBy("None");
    setWSpan(1);
    setWRoles(["Admin", "Pastor", "Head Leader", "Leader"]);
    const defaultScopes = getDefaultEventScopesForReport(
      activeReportId,
      "Attendance"
    );
    setWFilters(defaultScopes ? { eventScopes: defaultScopes } : {});
    setIsWidgetModalOpen(true);
  }

  function openEditWidgetModal(widget: UnifiedReportWidgetConfig) {
    setEditingWidgetId(widget.id);
    setEditingWidgetIsSystem(widget.isSystem);
    setWTitle(widget.title);
    setWDescription(widget.description);
    setWReportId(widget.reportId);
    setWSectionId(widget.sectionId);
    setWSource(widget.dataSource);
    setWChartType(widget.chartType);
    setWColorTheme(widget.colorTheme);
    setWDrillDown(widget.drillDownEnabled);
    setWClickAction(widget.clickAction);
    setWGroupBy(widget.groupBy);
    setWSpan(widget.span);
    setWRoles(widget.visibleToRoles);
    setWFilters(widget.filters ?? {});
    setIsWidgetModalOpen(true);
  }

  async function handleSaveWidgetModal(e: React.FormEvent) {
    e.preventDefault();
    if (!wTitle.trim()) {
      toast.error("Widget title is required.");
      return;
    }

    const cleanFilters: BuilderWidgetFilters = {
      ...(wFilters.dateFrom ? { dateFrom: wFilters.dateFrom } : {}),
      ...(wFilters.dateTo ? { dateTo: wFilters.dateTo } : {}),
      ...(wFilters.month && wFilters.month !== "all"
        ? { month: wFilters.month }
        : {}),
      ...(wFilters.year && wFilters.year !== "all"
        ? { year: wFilters.year }
        : {}),
      ...(wFilters.crossZone && wFilters.crossZone !== "all"
        ? { crossZone: wFilters.crossZone }
        : {}),
      ...(wFilters.church && wFilters.church !== "all"
        ? { church: wFilters.church }
        : {}),
      ...(wFilters.level && wFilters.level !== "all"
        ? { level: wFilters.level }
        : {}),
      ...(wFilters.eventType && wFilters.eventType !== "all"
        ? { eventType: wFilters.eventType }
        : {}),
      ...(wFilters.eventScopes && wFilters.eventScopes.length > 0
        ? { eventScopes: wFilters.eventScopes }
        : {}),
      ...(wFilters.actionStepType && wFilters.actionStepType !== "all"
        ? { actionStepType: wFilters.actionStepType }
        : {}),
    };

    const existing = editingWidgetId
      ? config.pages[wReportId]?.widgets.find((w) => w.id === editingWidgetId)
      : undefined;

    const nextWidget: UnifiedReportWidgetConfig = {
      id:
        editingWidgetId ??
        `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      systemKey: existing?.systemKey,
      reportId: wReportId,
      sectionId: wSectionId || modalReportSections[0]?.id || "",
      title: wTitle.trim(),
      description: wDescription.trim(),
      isSystem: editingWidgetIsSystem,
      visible: existing ? existing.visible : true,
      order: existing
        ? existing.order
        : (config.pages[wReportId]?.widgets.length ?? 0),
      span: wSpan,
      colorTheme: wColorTheme,
      chartType: wChartType,
      drillDownEnabled: wDrillDown,
      clickAction: wClickAction,
      dataSource: wSource,
      groupBy: wGroupBy,
      filters: cleanFilters,
      visibleToRoles: wRoles,
    };

    setConfig((prev) => {
      const targetPage = prev.pages[wReportId] ?? {
        reportId: wReportId,
        sections: [],
        widgets: [],
      };
      const nextWidgets = editingWidgetId
        ? targetPage.widgets.map((w) =>
            w.id === editingWidgetId ? nextWidget : w
          )
        : [...targetPage.widgets, nextWidget];
      return {
        ...prev,
        pages: {
          ...prev.pages,
          [wReportId]: {
            ...targetPage,
            widgets: nextWidgets,
          },
        },
      };
    });

    setHasUnsavedChanges(true);
    setIsWidgetModalOpen(false);
    setActiveReportId(wReportId);

    if (!nextWidget.isSystem) {
      const res = await runSingleBuilderWidgetAction(nextWidget);
      if (res.success && res.data) {
        setResultsByWidgetId((prev) => ({
          ...prev,
          [nextWidget.id]: res.data!,
        }));
      }
    }
  }

  function handleToggleWidgetVisibility(widgetId: string) {
    updateActivePage((page) => ({
      ...page,
      widgets: page.widgets.map((w) =>
        w.id === widgetId ? { ...w, visible: !w.visible } : w
      ),
    }));
  }

  function handleDuplicateWidget(widget: UnifiedReportWidgetConfig) {
    const copyId = `w-${crypto.randomUUID().slice(0, 8)}`;
    const clone: UnifiedReportWidgetConfig = {
      ...widget,
      id: copyId,
      systemKey: undefined,
      isSystem: false,
      title: `${widget.title} (Copy)`,
      order: activePage.widgets.length,
    };
    updateActivePage((page) => ({
      ...page,
      widgets: [...page.widgets, clone],
    }));
    void runSingleBuilderWidgetAction(clone).then((res) => {
      if (res.success && res.data) {
        setResultsByWidgetId((prev) => ({ ...prev, [copyId]: res.data! }));
      }
    });
  }

  function handleDeleteCustomWidget(widgetId: string) {
    updateActivePage((page) => ({
      ...page,
      widgets: page.widgets
        .filter((w) => w.id !== widgetId || w.isSystem)
        .map((w, idx) => ({ ...w, order: idx })),
    }));
  }

  function handleDropWidget(targetWidgetId: string) {
    if (!draggedWidgetId || draggedWidgetId === targetWidgetId) {
      setDraggedWidgetId(null);
      setDragOverWidgetId(null);
      return;
    }
    updateActivePage((page) => {
      const sorted = [...page.widgets].sort((a, b) => a.order - b.order);
      const fromIdx = sorted.findIndex((w) => w.id === draggedWidgetId);
      const toIdx = sorted.findIndex((w) => w.id === targetWidgetId);
      if (fromIdx < 0 || toIdx < 0) return page;
      const targetSectionId = sorted[toIdx]!.sectionId;
      const [moved] = sorted.splice(fromIdx, 1);
      sorted.splice(toIdx, 0, { ...moved!, sectionId: targetSectionId });
      return {
        ...page,
        widgets: sorted.map((w, idx) => ({ ...w, order: idx })),
      };
    });
    setDraggedWidgetId(null);
    setDragOverWidgetId(null);
  }

  async function handleSaveLayout() {
    setIsSaving(true);
    const res = await saveReportEngineConfigAction(config);
    if (!res.success || !res.data) {
      setIsSaving(false);
      toast.error(res.error ?? "Failed to save Report Builder configuration.");
      return;
    }
    setConfig(res.data);
    setHasUnsavedChanges(false);

    const savedPage = res.data.pages[activeReportId];
    const customWidgets =
      savedPage?.widgets.filter((w) => !w.isSystem && w.visible) ?? [];
    if (customWidgets.length > 0) {
      const refreshed = await runWidgetsForTargetAction(customWidgets);
      if (refreshed.success && refreshed.data) {
        setResultsByWidgetId((prev) => ({ ...prev, ...refreshed.data }));
      }
    }

    setIsSaving(false);
    router.refresh();
    toast.success("Report Builder saved. All report pages updated.");
  }

  async function handleResetToDefault() {
    setIsResetting(true);
    const res = await resetReportPageToDefaultAction(activeReportId);
    setIsResetting(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to reset report layout.");
      return;
    }
    setConfig(res.data);
    setHasUnsavedChanges(false);
    router.refresh();
    toast.success(`${activeRegistry.label} reset to default system layout.`);
  }

  function toggleRole(
    current: ReportVisibilityRole[],
    role: ReportVisibilityRole
  ): ReportVisibilityRole[] {
    if (role === "Admin") return current; // Admin always visible
    return current.includes(role)
      ? current.filter((r) => r !== role)
      : [...current, role];
  }

  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 1, currentYear, currentYear + 1].map(
    String
  );

  const sortedSections = [...activePage.sections].sort(
    (a, b) => a.order - b.order
  );
  const sortedWidgets = [...activePage.widgets].sort(
    (a, b) => a.order - b.order
  );

  const previewUserRole: UserRole =
    previewAsRole === "Admin"
      ? "admin"
      : previewAsRole === "Pastor"
        ? "pastor"
        : previewAsRole === "Head Leader"
          ? "level_head"
          : previewAsRole === "Leader"
            ? "leader"
            : "member";

  const previewResultsMap: Record<string, BuilderWidgetResult> = {};
  for (const w of activePage.widgets) {
    previewResultsMap[w.id] = resolveWidgetPreviewResult(
      w,
      resultsByWidgetId
    ).result;
  }

  const renderPreviewSystemWidget = React.useCallback(
    (w: UnifiedReportWidgetConfig) => (
      <SystemWidgetPreviewCard widget={w} realResults={resultsByWidgetId} />
    ),
    [resultsByWidgetId]
  );

  return (
    <div
      className={cn(
        "mx-auto space-y-6",
        isPreviewLayoutMode ? "max-w-[1600px]" : "max-w-7xl"
      )}
    >
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Reports &bull; Centralized Report Engine (Admin)
          </span>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight">
            <LayoutDashboard className="h-6 w-6 text-primary" />
            Report Builder
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            WYSIWYG report designer powered by the same DynamicReportSections
            engine used by live report pages.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={isPreviewLayoutMode ? "default" : "outline"}
            size="sm"
            onClick={() => setIsPreviewLayoutMode((v) => !v)}
          >
            <Columns2 className="h-4 w-4" />
            {isPreviewLayoutMode ? "Exit Preview Layout" : "Preview Layout"}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void openScopeAuditModal()}
          >
            <ShieldAlert className="h-4 w-4" />
            Event Scope Audit
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isResetting}
            onClick={() => void handleResetToDefault()}
          >
            {isResetting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RotateCcw className="h-4 w-4" />
            )}
            Reset to Default
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openAddSectionModal}
          >
            <FolderPlus className="h-4 w-4" />
            Add Section
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openAddWidgetModal()}
          >
            <Plus className="h-4 w-4" />
            Add Widget
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={isSaving}
            onClick={() => void handleSaveLayout()}
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {hasUnsavedChanges ? "Save Layout*" : "Save Layout"}
          </Button>
        </div>
      </div>

      {/* Report Registry Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {registeredReports.map((rep) => {
            const page = config.pages[rep.id];
            const visibleCount =
              page?.widgets.filter((w) => w.visible).length ?? 0;
            const totalCount = page?.widgets.length ?? 0;
            return (
              <button
                key={rep.id}
                type="button"
                onClick={() => setActiveReportId(rep.id)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  rep.id === activeReportId
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/40 text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <span>{rep.label}</span>
                <Badge
                  variant={rep.id === activeReportId ? "secondary" : "outline"}
                  className="px-1.5 py-0 text-[10px] tabular-nums"
                >
                  {visibleCount}/{totalCount}
                </Badge>
              </button>
            );
          })}
        </div>

        <Button asChild variant="ghost" size="sm">
          <Link href={activeRegistry.href}>
            View Live Page
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      {/* Sections & Widgets (+ optional Split-Screen Live Preview) */}
      <div
        className={cn(
          isPreviewLayoutMode
            ? "grid grid-cols-1 gap-6 xl:grid-cols-12"
            : "space-y-5"
        )}
      >
        <div
          className={cn(
            "space-y-5",
            isPreviewLayoutMode && "xl:col-span-6"
          )}
        >
        {sortedSections.map((sec, secIdx) => {
          const sectionWidgets = sortedWidgets.filter(
            (w) => w.sectionId === sec.id
          );

          return (
            <div
              key={sec.id}
              className={cn(
                "space-y-3 rounded-xl border border-border bg-card/40 p-4",
                !sec.visible && "opacity-60"
              )}
            >
              {/* Section Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wider">
                    {sec.title}
                  </h2>
                  {sec.isSystem ? (
                    <Badge variant="secondary" className="text-[10px]">
                      <Lock className="mr-1 h-2.5 w-2.5" />
                      System Section
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px]">
                      Custom Section
                    </Badge>
                  )}
                  <Badge variant="outline" className="text-[10px]">
                    {sec.columns} cols
                  </Badge>
                  {!sec.visible && (
                    <Badge variant="destructive" className="text-[10px]">
                      Hidden
                    </Badge>
                  )}
                  {sec.visibleToRoles.length < REPORT_VISIBILITY_ROLES.length && (
                    <Badge
                      variant="outline"
                      className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                    >
                      <ShieldAlert className="mr-1 h-2.5 w-2.5" />
                      Role Restricted
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => setPreviewSection(sec)}
                    title="Preview entire section"
                  >
                    <Eye className="mr-1 h-3.5 w-3.5" />
                    Preview
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    disabled={secIdx === 0}
                    onClick={() => handleMoveSection(sec.id, -1)}
                    title="Move section up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    disabled={secIdx === sortedSections.length - 1}
                    onClick={() => handleMoveSection(sec.id, 1)}
                    title="Move section down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => openEditSectionModal(sec)}
                    title="Edit section settings"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                  </Button>
                  {!sec.isSystem && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      onClick={() => handleDeleteCustomSection(sec.id)}
                      title="Delete custom section"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => openAddWidgetModal(sec.id)}
                  >
                    <Plus className="h-3 w-3" />
                    Add Widget
                  </Button>
                </div>
              </div>

              {/* Widgets Grid */}
              {sectionWidgets.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No widgets assigned to this section.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                  {sectionWidgets.map((widget) => {
                    const spanClass = isPreviewLayoutMode
                      ? "lg:col-span-3"
                      : widget.span === 3
                        ? "lg:col-span-3"
                        : widget.span === 2
                          ? "lg:col-span-2"
                          : "lg:col-span-1";

                    const isRoleRestricted =
                      widget.visibleToRoles.length <
                      REPORT_VISIBILITY_ROLES.length;

                    const resolvedPreview = resolveWidgetPreviewResult(
                      widget,
                      resultsByWidgetId
                    );

                    return (
                      <Card
                        key={widget.id}
                        draggable
                        onDragStart={() => setDraggedWidgetId(widget.id)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverWidgetId !== widget.id) {
                            setDragOverWidgetId(widget.id);
                          }
                        }}
                        onDragLeave={() => setDragOverWidgetId(null)}
                        onDrop={() => handleDropWidget(widget.id)}
                        onDragEnd={() => {
                          setDraggedWidgetId(null);
                          setDragOverWidgetId(null);
                        }}
                        className={cn(
                          spanClass,
                          "transition-all",
                          !widget.visible && "opacity-60 border-dashed",
                          draggedWidgetId === widget.id && "opacity-40",
                          dragOverWidgetId === widget.id &&
                            "ring-2 ring-primary"
                        )}
                      >
                        <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                          <div className="flex min-w-0 items-start gap-2">
                            <span
                              className="mt-0.5 cursor-grab text-muted-foreground hover:text-foreground"
                              title="Drag to reorder"
                            >
                              <GripVertical className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <CardTitle className="truncate text-sm font-semibold">
                                  {widget.title}
                                </CardTitle>
                                <Badge
                                  variant={
                                    widget.isSystem ? "secondary" : "outline"
                                  }
                                  className="px-1.5 py-0 text-[10px]"
                                >
                                  {widget.isSystem ? "System" : "Custom"}
                                </Badge>
                                {!widget.visible && (
                                  <Badge
                                    variant="destructive"
                                    className="px-1.5 py-0 text-[10px]"
                                  >
                                    Hidden
                                  </Badge>
                                )}
                                {isRoleRestricted && (
                                  <Badge
                                    variant="outline"
                                    className="border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[10px] text-amber-700 dark:text-amber-300"
                                    title={`Visible to: ${widget.visibleToRoles.join(", ")}`}
                                  >
                                    Role Restricted
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                                {widget.dataSource} &bull; {widget.chartType}
                                {widget.drillDownEnabled ? " • Drill-down" : ""}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-0.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => setPreviewWidget(widget)}
                              title="Preview Widget"
                            >
                              <Eye className="h-3.5 w-3.5 text-primary" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() =>
                                handleToggleWidgetVisibility(widget.id)
                              }
                              title={
                                widget.visible ? "Hide widget" : "Show widget"
                              }
                            >
                              {widget.visible ? (
                                <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                              ) : (
                                <Eye className="h-3.5 w-3.5 text-emerald-600" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => openEditWidgetModal(widget)}
                              title="Edit widget settings"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => handleDuplicateWidget(widget)}
                              title="Duplicate widget"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                            {!widget.isSystem && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-destructive hover:text-destructive"
                                onClick={() =>
                                  handleDeleteCustomWidget(widget.id)
                                }
                                title="Delete custom widget"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </CardHeader>

                        {/* Inline Widget Preview */}
                        <CardContent>
                          {widget.isSystem ? (
                            <SystemWidgetPreviewCard
                              widget={widget}
                              realResults={resultsByWidgetId}
                              compact
                            />
                          ) : (
                            <div className="max-h-40 overflow-hidden">
                              <BuilderWidgetRenderer
                                widget={toBuilderWidgetConfig(widget)}
                                result={resolvedPreview.result}
                              />
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        </div>

        {/* Split-Screen Live Report Preview Pane */}
        {isPreviewLayoutMode && (
          <div className="space-y-4 rounded-xl border border-primary/30 bg-background p-4 shadow-sm xl:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Live Report Preview ({activeRegistry.label})
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Reflects unsaved changes instantly using the live report
                  renderer.
                </p>
              </div>
              <Select
                value={previewAsRole}
                onValueChange={(v) =>
                  setPreviewAsRole(v as ReportVisibilityRole)
                }
              >
                <SelectTrigger className="h-8 w-40 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REPORT_VISIBILITY_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      As {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DynamicReportSections
              pageConfig={activePage}
              userRole={previewUserRole}
              customResults={previewResultsMap}
              renderSystemWidget={renderPreviewSystemWidget}
            />
          </div>
        )}
      </div>

      {/* Widget Preview Modal */}
      <Dialog
        open={Boolean(previewWidget)}
        onOpenChange={(open) => {
          if (!open) setPreviewWidget(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Widget Preview: {previewWidget?.title}
              {previewWidget && (
                <Badge
                  variant={previewWidget.isSystem ? "secondary" : "outline"}
                  className="text-[10px]"
                >
                  {previewWidget.isSystem ? "System Widget" : "Custom Widget"}
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription>
              Rendered using the live DynamicReportSections component (real data
              when available, sample data fallback otherwise).
            </DialogDescription>
          </DialogHeader>
          {previewWidget && (
            <DynamicReportSections
              pageConfig={
                {
                  reportId: activeReportId,
                  sections: [
                    {
                      id: previewWidget.sectionId,
                      title:
                        activePage.sections.find(
                          (s) => s.id === previewWidget.sectionId
                        )?.title ?? "Preview",
                      columns: 1,
                      visible: true,
                      order: 0,
                      visibleToRoles: ["Admin"],
                      isSystem: false,
                    },
                  ],
                  widgets: [{ ...previewWidget, visible: true }],
                } satisfies ReportPageConfig
              }
              userRole="admin"
              customResults={previewResultsMap}
              renderSystemWidget={renderPreviewSystemWidget}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Section Preview Modal */}
      <Dialog
        open={Boolean(previewSection)}
        onOpenChange={(open) => {
          if (!open) setPreviewSection(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Section Preview: {previewSection?.title}</DialogTitle>
            <DialogDescription>
              Rendered exactly as it appears inside {activeRegistry.label}.
            </DialogDescription>
          </DialogHeader>
          {previewSection && (
            <DynamicReportSections
              pageConfig={{
                reportId: activeReportId,
                sections: [{ ...previewSection, visible: true }],
                widgets: sortedWidgets.filter(
                  (w) => w.sectionId === previewSection.id
                ),
              }}
              userRole="admin"
              customResults={previewResultsMap}
              renderSystemWidget={renderPreviewSystemWidget}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Add / Edit Section Dialog */}
      <Dialog open={isSectionModalOpen} onOpenChange={setIsSectionModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingSectionId ? "Edit Report Section" : "Add Report Section"}
            </DialogTitle>
            <DialogDescription>
              Configure section display title, column layout, and role
              visibility.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveSectionModal} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sec-title" className="text-xs">
                Display Title
              </Label>
              <Input
                id="sec-title"
                value={secTitle}
                onChange={(e) => setSecTitle(e.target.value)}
                placeholder="e.g. December Activity"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Layout Columns</Label>
                <Select
                  value={String(secColumns)}
                  onValueChange={(v) =>
                    setSecColumns(Number(v) as 1 | 2 | 3 | 4)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 Column</SelectItem>
                    <SelectItem value="2">2 Columns</SelectItem>
                    <SelectItem value="3">3 Columns</SelectItem>
                    <SelectItem value="4">4 Columns</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Visibility</Label>
                <Select
                  value={secVisible ? "visible" : "hidden"}
                  onValueChange={(v) => setSecVisible(v === "visible")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="visible">Visible</SelectItem>
                    <SelectItem value="hidden">Hidden</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Role Visibility</Label>
              <div className="flex flex-wrap gap-1.5">
                {REPORT_VISIBILITY_ROLES.map((role) => {
                  const checked = secRoles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      disabled={role === "Admin"}
                      onClick={() =>
                        setSecRoles((prev) => toggleRole(prev, role))
                      }
                      className={cn(
                        "cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                        checked
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-muted/20 text-muted-foreground"
                      )}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsSectionModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">
                {editingSectionId ? "Update Section" : "Add Section"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Widget Dialog */}
      <Dialog open={isWidgetModalOpen} onOpenChange={setIsWidgetModalOpen}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingWidgetId
                ? editingWidgetIsSystem
                  ? "Edit System Widget"
                  : "Edit Custom Widget"
                : "Create Report Widget"}
            </DialogTitle>
            <DialogDescription>
              Configure widget title, description, theme, chart type,
              drill-down, data source, and role visibility.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveWidgetModal} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="w-title" className="text-xs">
                  Title
                </Label>
                <Input
                  id="w-title"
                  value={wTitle}
                  onChange={(e) => setWTitle(e.target.value)}
                  placeholder="e.g. Christmas Attendance"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="w-desc" className="text-xs">
                  Description
                </Label>
                <Input
                  id="w-desc"
                  value={wDescription}
                  onChange={(e) => setWDescription(e.target.value)}
                  placeholder="Short description"
                />
              </div>
            </div>

            {/* Show In + Section */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Show In</Label>
                <Select
                  value={wReportId}
                  disabled={editingWidgetIsSystem}
                  onValueChange={(v) => {
                    setWReportId(v);
                    const secs = config.pages[v]?.sections ?? [];
                    if (secs[0]) setWSectionId(secs[0].id);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {registeredReports.map((rep) => (
                      <SelectItem key={rep.id} value={rep.id}>
                        {rep.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Section</Label>
                <Select value={wSectionId} onValueChange={setWSectionId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {modalReportSections.map((sec) => (
                      <SelectItem key={sec.id} value={sec.id}>
                        {sec.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Data Source, Chart Type, Color Theme */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Data Source</Label>
                <Select
                  value={wSource}
                  onValueChange={(v) => setWSource(v as BuilderDataSource)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BUILDER_DATA_SOURCES.map((src) => (
                      <SelectItem key={src} value={src}>
                        {src}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Chart Type</Label>
                <Select
                  value={wChartType}
                  onValueChange={(v) =>
                    setWChartType(v as BuilderVisualization)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BUILDER_VISUALIZATIONS.map((viz) => (
                      <SelectItem key={viz} value={viz}>
                        {viz}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Color Theme</Label>
                <Select
                  value={wColorTheme}
                  onValueChange={(v) => setWColorTheme(v as WidgetColorTheme)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WIDGET_COLOR_THEMES.map((theme) => (
                      <SelectItem key={theme.id} value={theme.id}>
                        {theme.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Grouping, Width, Drill-down, Click Action */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Group By</Label>
                <Select
                  value={wGroupBy}
                  onValueChange={(v) => setWGroupBy(v as BuilderGroupBy)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BUILDER_GROUP_BY_OPTIONS.map((grp) => (
                      <SelectItem key={grp} value={grp}>
                        {grp}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Width</Label>
                <Select
                  value={String(wSpan)}
                  onValueChange={(v) => setWSpan(Number(v) as 1 | 2 | 3)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 Col</SelectItem>
                    <SelectItem value="2">2 Cols</SelectItem>
                    <SelectItem value="3">Full (3)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Drill-down</Label>
                <Select
                  value={wDrillDown ? "enabled" : "disabled"}
                  onValueChange={(v) => setWDrillDown(v === "enabled")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="enabled">Enabled</SelectItem>
                    <SelectItem value="disabled">Disabled</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Click Action</Label>
                <Select
                  value={wClickAction}
                  onValueChange={(v) => setWClickAction(v as WidgetClickAction)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WIDGET_CLICK_ACTIONS.map((act) => (
                      <SelectItem key={act.id} value={act.id}>
                        {act.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Role Visibility */}
            <div className="space-y-1.5">
              <Label className="text-xs">Role Visibility</Label>
              <div className="flex flex-wrap gap-1.5">
                {REPORT_VISIBILITY_ROLES.map((role) => {
                  const checked = wRoles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      disabled={role === "Admin"}
                      onClick={() =>
                        setWRoles((prev) => toggleRole(prev, role))
                      }
                      className={cn(
                        "cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                        checked
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-muted/20 text-muted-foreground"
                      )}
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filters (for custom widgets) */}
            {!editingWidgetIsSystem && (
              <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
                <p className="text-xs font-semibold">Filters (Optional)</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Date From</Label>
                    <Input
                      type="date"
                      value={wFilters.dateFrom ?? ""}
                      onChange={(e) =>
                        setWFilters((f) => ({ ...f, dateFrom: e.target.value }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Date To</Label>
                    <Input
                      type="date"
                      value={wFilters.dateTo ?? ""}
                      onChange={(e) =>
                        setWFilters((f) => ({ ...f, dateTo: e.target.value }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Month</Label>
                    <Select
                      value={wFilters.month ?? "all"}
                      onValueChange={(v) =>
                        setWFilters((f) => ({ ...f, month: v }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Months</SelectItem>
                        {MONTH_OPTIONS.map((m) => (
                          <SelectItem key={m.value} value={m.value}>
                            {m.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Year</Label>
                    <Select
                      value={wFilters.year ?? "all"}
                      onValueChange={(v) =>
                        setWFilters((f) => ({ ...f, year: v }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Years</SelectItem>
                        {yearOptions.map((y) => (
                          <SelectItem key={y} value={y}>
                            {y}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Cross Zone</Label>
                    <Select
                      value={wFilters.crossZone ?? "all"}
                      onValueChange={(v) =>
                        setWFilters((f) => ({ ...f, crossZone: v }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Zones</SelectItem>
                        {crossZones.map((z) => (
                          <SelectItem key={z} value={z}>
                            {z}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Church</Label>
                    <Select
                      value={wFilters.church ?? "all"}
                      onValueChange={(v) =>
                        setWFilters((f) => ({ ...f, church: v }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Churches</SelectItem>
                        {churches.map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Church Level</Label>
                    <Select
                      value={wFilters.level ?? "all"}
                      onValueChange={(v) =>
                        setWFilters((f) => ({ ...f, level: v }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Levels</SelectItem>
                        {ATTENDANCE_GATHERING_LEVELS.map((l) => (
                          <SelectItem key={l} value={l}>
                            {l}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Event Type</Label>
                    <Select
                      value={wFilters.eventType ?? "all"}
                      onValueChange={(v) =>
                        setWFilters((f) => ({ ...f, eventType: v }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Event Types</SelectItem>
                        {EVENT_TYPE_FILTER_OPTIONS.map((et) => (
                          <SelectItem key={et} value={et}>
                            {et}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {(wSource === "Attendance" || wSource === "Special Events") && (
                  <div className="space-y-1.5">
                    <Label className="text-[11px]">
                      Event Scope (Multi-select)
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setWFilters((f) => ({ ...f, eventScopes: undefined }))
                        }
                        className={cn(
                          "rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                          !wFilters.eventScopes ||
                            wFilters.eventScopes.length === 0
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-card hover:bg-muted/50"
                        )}
                      >
                        All Scopes
                      </button>
                      {SPECIAL_EVENT_SCOPES.map((sc) => {
                        const selected = (wFilters.eventScopes ?? []).includes(
                          sc
                        );
                        return (
                          <button
                            key={sc}
                            type="button"
                            onClick={() =>
                              setWFilters((f) => {
                                const current = f.eventScopes ?? [];
                                const next = selected
                                  ? current.filter((x) => x !== sc)
                                  : [...current, sc];
                                return {
                                  ...f,
                                  eventScopes:
                                    next.length > 0 ? next : undefined,
                                };
                              })
                            }
                            className={cn(
                              "rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                              selected
                                ? "border-primary bg-primary/15 text-primary"
                                : "border-border bg-card hover:bg-muted/50"
                            )}
                          >
                            {EVENT_SCOPE_LABELS[sc]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {wSource === "Action Steps" && (
                  <div className="space-y-1">
                    <Label className="text-[11px]">Action Step Type</Label>
                    <Select
                      value={wFilters.actionStepType ?? "all"}
                      onValueChange={(v) =>
                        setWFilters((f) => ({ ...f, actionStepType: v }))
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Action Steps</SelectItem>
                        {ACTION_STEPS.map((st) => (
                          <SelectItem key={st} value={st}>
                            {st}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsWidgetModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">
                {editingWidgetId ? "Update Widget" : "Add Widget"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Admin-Only Event Scope Audit Modal (Legacy & Unscoped Events) */}
      <Dialog open={isScopeAuditOpen} onOpenChange={setIsScopeAuditOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-primary" />
              Special Event Scope Audit
            </DialogTitle>
            <DialogDescription>
              Inspect Special Events and assign their correct Event Scope and
              Owner without modifying or deleting any attendance records.
            </DialogDescription>
          </DialogHeader>

          {isLoadingAudit ? (
            <div className="flex items-center justify-center py-10 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading special events...
            </div>
          ) : auditEvents.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              No active special events found.
            </p>
          ) : (
            <div className="space-y-3">
              {auditEvents.map((ev) => {
                const draft = auditDrafts[ev.id] ?? {
                  scope: ev.event_scope ?? "Church-wide",
                  owner: ev.event_owner ?? "",
                };
                const ownerOptions =
                  draft.scope === "Church"
                    ? churches
                    : draft.scope === "Cross Zone"
                      ? crossZones
                      : draft.scope === "Church Level"
                        ? [...ATTENDANCE_GATHERING_LEVELS]
                        : ["All Churches"];
                const isMissingScope = !ev.event_scope;

                return (
                  <div
                    key={ev.id}
                    className={cn(
                      "space-y-2.5 rounded-lg border p-3 text-xs",
                      isMissingScope
                        ? "border-amber-500/50 bg-amber-500/5"
                        : "border-border bg-card/50"
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{ev.title}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {ev.event_date} &bull;{" "}
                          {ev.special_event_type ?? "Special Event"} &bull;{" "}
                          {ev.status}
                        </p>
                      </div>
                      <Badge
                        variant={isMissingScope ? "destructive" : "outline"}
                        className="text-[10px]"
                      >
                        {ev.event_scope
                          ? `${EVENT_SCOPE_LABELS[ev.event_scope]}${ev.event_owner ? `: ${ev.event_owner}` : ""}`
                          : "Missing Scope"}
                      </Badge>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-12 sm:items-center">
                      <div className="sm:col-span-5">
                        <Select
                          value={draft.scope}
                          onValueChange={(val) => {
                            const nextScope = val as SpecialEventScope;
                            const nextOwner =
                              nextScope === "Church-wide"
                                ? "All Churches"
                                : nextScope === "Church"
                                  ? churches[0] ?? ""
                                  : nextScope === "Cross Zone"
                                    ? crossZones[0] ?? ""
                                    : ATTENDANCE_GATHERING_LEVELS[0];
                            setAuditDrafts((prev) => ({
                              ...prev,
                              [ev.id]: { scope: nextScope, owner: nextOwner },
                            }));
                          }}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {SPECIAL_EVENT_SCOPES.map((sc) => (
                              <SelectItem key={sc} value={sc}>
                                {EVENT_SCOPE_LABELS[sc]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="sm:col-span-5">
                        <Select
                          value={draft.owner || ownerOptions[0] || ""}
                          disabled={draft.scope === "Church-wide"}
                          onValueChange={(val) =>
                            setAuditDrafts((prev) => ({
                              ...prev,
                              [ev.id]: { ...draft, owner: val },
                            }))
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder="Select Owner" />
                          </SelectTrigger>
                          <SelectContent>
                            {ownerOptions.map((opt) => (
                              <SelectItem key={opt} value={opt}>
                                {opt}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="sm:col-span-2 flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 w-full text-xs"
                          disabled={savingAuditEventId === ev.id}
                          onClick={() => void handleSaveAuditEvent(ev.id)}
                        >
                          {savingAuditEventId === ev.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            "Save"
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
