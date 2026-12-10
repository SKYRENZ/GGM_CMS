"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  Eye,
  EyeOff,
  LayoutGrid,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchReportBuilderConfigAction,
  saveReportBuilderConfigAction,
} from "@/app/(dashboard)/reports/builder-actions";
import {
  getDefaultReportBuilderConfig,
  getWidgetCatalog,
  REPORT_BUILDER_ROLES,
  type ReportBuilderConfig,
  type ReportBuilderRole,
  type ReportBuilderType,
  type ReportWidgetConfig,
  type ReportWidgetDefinition,
} from "@/lib/reports/builder-config";
import { cn } from "@/lib/utils";
import { ROLE_LABELS } from "@/types/auth";

function WidgetPreviewSkeleton({
  kind,
}: {
  kind: ReportWidgetDefinition["previewKind"];
}) {
  if (kind === "progress") {
    return (
      <div className="space-y-1.5 pt-1">
        <div className="flex justify-between text-[11px] text-muted-foreground">
          <span>6 / 9 Submitted</span>
          <span>Missing: 3</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full w-2/3 rounded-full bg-primary" />
        </div>
      </div>
    );
  }
  if (kind === "chart") {
    return (
      <div className="flex h-12 items-end gap-1.5 pt-1">
        <div className="h-5 flex-1 rounded-t bg-primary/30" />
        <div className="h-9 flex-1 rounded-t bg-primary/50" />
        <div className="h-7 flex-1 rounded-t bg-primary/40" />
        <div className="h-11 flex-1 rounded-t bg-primary/70" />
        <div className="h-6 flex-1 rounded-t bg-primary/40" />
      </div>
    );
  }
  if (kind === "list") {
    return (
      <div className="space-y-1 pt-1">
        <div className="flex items-center justify-between rounded bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground">
          <span>Bethel</span>
          <span>Leader: Assigned</span>
        </div>
        <div className="flex items-center justify-between rounded bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground">
          <span>Mt. Moriah</span>
          <span>Leader: Assigned</span>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-baseline justify-between pt-1">
      <span className="text-xl font-bold tabular-nums">42</span>
      <span className="text-[11px] text-muted-foreground">Current Period</span>
    </div>
  );
}

export function ReportBuilder() {
  const [config, setConfig] = React.useState<ReportBuilderConfig>(() =>
    getDefaultReportBuilderConfig()
  );
  const [isLoaded, setIsLoaded] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = React.useState(false);

  const [reportType, setReportType] =
    React.useState<ReportBuilderType>("cross-zones");
  const [selectedWidgetId, setSelectedWidgetId] = React.useState<string>(
    "kidstory"
  );
  const [previewRole, setPreviewRole] = React.useState<
    ReportBuilderRole | "all"
  >("all");
  const [isMobileAddOpen, setIsMobileAddOpen] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await fetchReportBuilderConfigAction();
      if (cancelled) return;
      if (res.success && res.data) {
        setConfig(res.data);
      }
      setIsLoaded(true);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const catalog = React.useMemo(
    () => getWidgetCatalog(reportType),
    [reportType]
  );

  const widgets = React.useMemo(
    () => [...config[reportType]].sort((a, b) => a.order - b.order),
    [config, reportType]
  );

  const selectedWidget = React.useMemo(
    () =>
      widgets.find((w) => w.id === selectedWidgetId) ?? widgets[0] ?? null,
    [widgets, selectedWidgetId]
  );

  const selectedCatalogItem = React.useMemo(
    () => catalog.find((c) => c.id === selectedWidget?.id) ?? null,
    [catalog, selectedWidget]
  );

  const visiblePreviewWidgets = React.useMemo(
    () =>
      widgets.filter((w) => {
        if (!w.visible) return false;
        if (previewRole === "all" || previewRole === "admin") return true;
        return w.visibleToRoles.includes(previewRole);
      }),
    [widgets, previewRole]
  );

  function updateWidgetList(
    updater: (prev: ReportWidgetConfig[]) => ReportWidgetConfig[]
  ) {
    setConfig((prev) => {
      const nextList = updater(prev[reportType]).map((w, idx) => ({
        ...w,
        order: idx,
      }));
      return {
        ...prev,
        [reportType]: nextList,
      };
    });
    setHasUnsavedChanges(true);
  }

  function handleSelectReportType(nextType: ReportBuilderType) {
    setReportType(nextType);
    const nextFirst = config[nextType][0]?.id ?? "";
    setSelectedWidgetId(nextFirst);
  }

  function handleToggleVisible(widgetId: string) {
    updateWidgetList((list) =>
      list.map((w) => (w.id === widgetId ? { ...w, visible: !w.visible } : w))
    );
  }

  function handleAddOrEnableWidget(widgetId: string) {
    updateWidgetList((list) =>
      list.map((w) => (w.id === widgetId ? { ...w, visible: true } : w))
    );
    setSelectedWidgetId(widgetId);
    setIsMobileAddOpen(false);
  }

  function handleMoveWidget(widgetId: string, direction: -1 | 1) {
    updateWidgetList((list) => {
      const sorted = [...list].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((w) => w.id === widgetId);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) {
        return sorted;
      }
      const copy = [...sorted];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  }

  function handleUpdateTitle(widgetId: string, title: string) {
    updateWidgetList((list) =>
      list.map((w) => (w.id === widgetId ? { ...w, title } : w))
    );
  }

  function handleToggleRole(widgetId: string, role: ReportBuilderRole) {
    updateWidgetList((list) =>
      list.map((w) => {
        if (w.id !== widgetId) return w;
        const exists = w.visibleToRoles.includes(role);
        const nextRoles = exists
          ? w.visibleToRoles.filter((r) => r !== role)
          : [...w.visibleToRoles, role];
        return { ...w, visibleToRoles: nextRoles };
      })
    );
  }

  async function handleSave() {
    setIsSaving(true);
    const res = await saveReportBuilderConfigAction(config);
    setIsSaving(false);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to save Report Builder layout.");
      return;
    }
    setConfig(res.data);
    setHasUnsavedChanges(false);
    toast.success("Report Builder layout saved.");
  }

  function handleResetDefaults() {
    const defaults = getDefaultReportBuilderConfig();
    setConfig((prev) => ({
      ...prev,
      [reportType]: defaults[reportType],
    }));
    setHasUnsavedChanges(true);
  }

  if (!isLoaded) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Skeleton className="h-96 lg:col-span-3" />
        <Skeleton className="h-96 lg:col-span-5" />
        <Skeleton className="h-96 lg:col-span-4" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Toolbar: Report Type + Save / Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSelectReportType("cross-zones")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
              reportType === "cross-zones"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted/40 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <BarChart3 className="h-4 w-4" />
            Cross Zone Reports
          </button>
          <button
            type="button"
            onClick={() => handleSelectReportType("gatherings")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
              reportType === "gatherings"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted/40 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            )}
          >
            <Sparkles className="h-4 w-4" />
            Church Level Reports
          </button>
        </div>

        <div className="flex items-center gap-2">
          {hasUnsavedChanges && (
            <Badge
              variant="outline"
              className="border-amber-500/40 text-[11px] text-amber-600 dark:text-amber-400"
            >
              Unsaved Changes
            </Badge>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetDefaults}
            disabled={isSaving}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleSave()}
            disabled={isSaving}
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save Layout
          </Button>
        </div>
      </div>

      {/* Mobile Add Section Button */}
      <div className="flex items-center justify-between gap-2 lg:hidden">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full gap-2"
          onClick={() => setIsMobileAddOpen(true)}
        >
          <Plus className="h-4 w-4" />
          Add Section
        </Button>
      </div>

      {/* Three-Column Desktop Layout (Available Widgets | Live Preview | Widget Settings) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN (Desktop): Available Widgets */}
        <Card className="hidden lg:col-span-3 lg:block">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <LayoutGrid className="h-4 w-4 text-primary" />
              Available Widgets
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 pt-0">
            {catalog.map((cat) => {
              const widget = widgets.find((w) => w.id === cat.id);
              const isVisible = widget?.visible ?? false;
              const isSelected = selectedWidget?.id === cat.id;

              return (
                <div
                  key={cat.id}
                  onClick={() => setSelectedWidgetId(cat.id)}
                  className={cn(
                    "cursor-pointer rounded-lg border p-2.5 transition-colors",
                    isSelected
                      ? "border-primary bg-primary/5"
                      : "border-border bg-muted/20 hover:border-primary/40"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">
                        {widget?.title || cat.defaultTitle}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {cat.category}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant={isVisible ? "secondary" : "outline"}
                      size="sm"
                      className="h-6 shrink-0 px-2 text-[11px]"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleVisible(cat.id);
                        setSelectedWidgetId(cat.id);
                      }}
                    >
                      {isVisible ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-500" />
                          Added
                        </>
                      ) : (
                        <>
                          <Plus className="h-3 w-3" />
                          Add
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* CENTER COLUMN: Live Report Preview */}
        <Card className="lg:col-span-5">
          <CardHeader className="space-y-2 pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Eye className="h-4 w-4 text-primary" />
                Live Report Preview
              </CardTitle>
              <span className="text-[11px] text-muted-foreground">
                {visiblePreviewWidgets.length} active
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setPreviewRole("all")}
                className={cn(
                  "cursor-pointer rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  previewRole === "all"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                )}
              >
                All
              </button>
              {REPORT_BUILDER_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setPreviewRole(r)}
                  className={cn(
                    "cursor-pointer rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                    previewRole === r
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  )}
                >
                  {ROLE_LABELS[r]}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-0">
            {visiblePreviewWidgets.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
                No visible widgets for this view. Add a widget to preview.
              </div>
            ) : (
              visiblePreviewWidgets.map((widget, idx) => {
                const cat = catalog.find((c) => c.id === widget.id);
                const isSelected = selectedWidget?.id === widget.id;
                return (
                  <div
                    key={widget.id}
                    onClick={() => setSelectedWidgetId(widget.id)}
                    className={cn(
                      "cursor-pointer rounded-xl border p-3 transition-all",
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                        : "border-border bg-background hover:border-primary/40"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold uppercase tracking-wide text-primary">
                          {widget.title || cat?.defaultTitle}
                        </p>
                      </div>
                      <div
                        className="flex shrink-0 items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          disabled={idx === 0}
                          onClick={() => handleMoveWidget(widget.id, -1)}
                          aria-label={`Move ${widget.title} up`}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          disabled={idx === visiblePreviewWidgets.length - 1}
                          onClick={() => handleMoveWidget(widget.id, 1)}
                          aria-label={`Move ${widget.title} down`}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-muted-foreground hover:text-destructive"
                          onClick={() => handleToggleVisible(widget.id)}
                          aria-label={`Hide ${widget.title}`}
                        >
                          <EyeOff className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    {cat && <WidgetPreviewSkeleton kind={cat.previewKind} />}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* RIGHT COLUMN: Widget Settings */}
        <Card className="lg:col-span-4">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <SlidersHorizontal className="h-4 w-4 text-primary" />
              Widget Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-0">
            {!selectedWidget || !selectedCatalogItem ? (
              <p className="text-xs text-muted-foreground">
                Select a widget from Available Widgets or Live Preview to
                configure its settings.
              </p>
            ) : (
              <>
                <div className="space-y-1">
                  <p className="text-xs font-semibold">
                    {selectedCatalogItem.defaultTitle}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {selectedCatalogItem.description}
                  </p>
                </div>

                {/* Show / Hide */}
                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2.5">
                  <span className="text-xs font-medium">Visibility</span>
                  <Button
                    type="button"
                    size="sm"
                    variant={selectedWidget.visible ? "default" : "outline"}
                    className="h-7 gap-1.5 text-xs"
                    onClick={() => handleToggleVisible(selectedWidget.id)}
                  >
                    {selectedWidget.visible ? (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Shown
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Hidden
                      </>
                    )}
                  </Button>
                </div>

                {/* Title */}
                <div className="space-y-1.5">
                  <Label htmlFor="widget-title-input" className="text-xs">
                    Widget Title
                  </Label>
                  <Input
                    id="widget-title-input"
                    value={selectedWidget.title}
                    onChange={(e) =>
                      handleUpdateTitle(selectedWidget.id, e.target.value)
                    }
                    placeholder={selectedCatalogItem.defaultTitle}
                    className="h-8 text-sm"
                  />
                </div>

                {/* Sort Order */}
                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2">
                  <div>
                    <p className="text-xs font-medium">Sort Order</p>
                    <p className="text-[11px] text-muted-foreground">
                      Position {selectedWidget.order + 1} of {widgets.length}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      disabled={selectedWidget.order === 0}
                      onClick={() => handleMoveWidget(selectedWidget.id, -1)}
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      disabled={selectedWidget.order === widgets.length - 1}
                      onClick={() => handleMoveWidget(selectedWidget.id, 1)}
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Role Visibility Rules */}
                <div className="space-y-2">
                  <Label className="text-xs">Role Visibility Rules</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {REPORT_BUILDER_ROLES.map((role) => {
                      const active =
                        selectedWidget.visibleToRoles.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() =>
                            handleToggleRole(selectedWidget.id, role)
                          }
                          className={cn(
                            "cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                            active
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-muted/20 text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {ROLE_LABELS[role]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Mobile Bottom Sheet: Add Section */}
      {isMobileAddOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setIsMobileAddOpen(false)}
          />
          <div className="fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold">Add Report Section</h3>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setIsMobileAddOpen(false)}
                aria-label="Close Add Section"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-2">
              {catalog.map((cat) => {
                const widget = widgets.find((w) => w.id === cat.id);
                const isVisible = widget?.visible ?? false;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleAddOrEnableWidget(cat.id)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-background p-3 text-left hover:border-primary/50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        {widget?.title || cat.defaultTitle}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {cat.description}
                      </p>
                    </div>
                    <Badge variant={isVisible ? "secondary" : "outline"}>
                      {isVisible ? "Shown" : "Add"}
                    </Badge>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
