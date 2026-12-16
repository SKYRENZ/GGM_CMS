"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  GripVertical,
  Layers,
  Loader2,
  Lock,
  Plus,
  Save,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteExportPresetAction,
  generateCustomExportDataAction,
  previewCustomExportAction,
  saveExportPresetAction,
} from "@/app/(dashboard)/cross-zones/export/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  exportCustomDataToCsv,
  exportCustomDataToExcel,
} from "@/lib/export/custom-export-generator";
import {
  EXPORT_DATA_SOURCES,
  EXPORT_FILTER_OPERATOR_LABELS,
  getDefaultExportConfig,
  type CustomExportConfig,
  type CustomExportQueryResponse,
  type ExcelSheetSplit,
  type ExportDataSourceId,
  type ExportFilterCondition,
  type ExportFilterOperator,
  type ExportFormat,
  type ExportPreset,
  type ExportScopeMode,
} from "@/lib/export/custom-export-types";
import { cn } from "@/lib/utils";
import {
  ASSIGNED_MINISTRIES,
  type AssignedMinistry,
} from "@/types/auth";
import {
  LEVELS,
  type Level,
  type SatelliteChurchWithZones,
} from "@/types/people";

const STEPS = [
  { id: 1, label: "Data Source", icon: Database },
  { id: 2, label: "Scope", icon: Layers },
  { id: 3, label: "Columns", icon: SlidersHorizontal },
  { id: 4, label: "Filters", icon: Filter },
  { id: 5, label: "Sort & Group", icon: ArrowUp },
  { id: 6, label: "Preview", icon: Eye },
  { id: 7, label: "Export", icon: Download },
] as const;

const MINISTRY_TO_LEVELS: Record<AssignedMinistry, Level[]> = {
  "Adult & Young Adult": ["Adult", "Young Adult"],
  Singles: ["Singles"],
  Youth: ["Youth"],
  Bridging: ["Bridging"],
  Kids: ["Kids"],
};

function getDeduplicateOptions(
  dataSource: ExportDataSourceId
): Array<{ value: string; label: string }> {
  if (dataSource === "people") {
    return [
      { value: "none", label: "Keep All Records (No Deduplication)" },
      {
        value: "last_name_zone",
        label: "One per Family & Cross Zone (Last Name + Zone)",
      },
      { value: "last_name", label: "One per Family (Last Name)" },
      { value: "mobile_number", label: "One per Mobile Number (Household)" },
      { value: "full_name", label: "One per Full Name" },
    ];
  }
  if (dataSource === "action_steps") {
    return [
      { value: "none", label: "Keep All Activity Records" },
      { value: "full_name", label: "One per Person (Full Name)" },
    ];
  }
  if (dataSource === "attendance_records") {
    return [
      { value: "none", label: "Keep All Check-Ins" },
      { value: "person_name", label: "One per Attendee (Unique People)" },
    ];
  }
  if (dataSource === "church_level_memberships") {
    return [
      { value: "none", label: "Keep All Memberships" },
      { value: "full_name", label: "One per Person (Full Name)" },
    ];
  }
  return [
    { value: "none", label: "Keep All Monthly Summaries" },
    { value: "cross_zone", label: "Latest One per Cross Zone" },
  ];
}

interface CustomExportBuilderProps {
  churches: SatelliteChurchWithZones[];
  scopeLabel: string;
  lockedChurchId: string | null;
  initialPresets: ExportPreset[];
}

export function CustomExportBuilder({
  churches,
  scopeLabel,
  lockedChurchId,
  initialPresets,
}: CustomExportBuilderProps) {
  const [step, setStep] = React.useState<number>(1);
  const [config, setConfig] = React.useState<CustomExportConfig>(() =>
    getDefaultExportConfig("people")
  );
  const [presets, setPresets] = React.useState<ExportPreset[]>(initialPresets);
  const [activePresetId, setActivePresetId] = React.useState<string>("");
  const [presetNameInput, setPresetNameInput] = React.useState<string>("");
  const [isSavingPreset, setIsSavingPreset] = React.useState(false);

  const [collapsedCategories, setCollapsedCategories] = React.useState<
    Record<string, boolean>
  >({});
  const [draggedColumnKey, setDraggedColumnKey] = React.useState<string | null>(
    null
  );

  const [previewData, setPreviewData] =
    React.useState<CustomExportQueryResponse | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);

  const sourceMeta = EXPORT_DATA_SOURCES[config.dataSource];

  const categories = React.useMemo(() => {
    const map = new Map<string, typeof sourceMeta.columns>();
    for (const col of sourceMeta.columns) {
      const list = map.get(col.category) ?? [];
      list.push(col);
      map.set(col.category, list);
    }
    return Array.from(map.entries());
  }, [sourceMeta]);

  const selectedColumnKeys = React.useMemo(
    () => new Set(config.selectedColumns.map((c) => c.key)),
    [config.selectedColumns]
  );

  const allAvailableZones = React.useMemo(
    () => churches.flatMap((c) => c.cross_zones.map((z) => z.name)),
    [churches]
  );

  function handleChangeDataSource(nextSource: ExportDataSourceId) {
    if (nextSource === config.dataSource) return;
    setConfig(getDefaultExportConfig(nextSource));
    setPreviewData(null);
    setActivePresetId("");
  }

  function toggleColumn(key: string, defaultLabel: string) {
    setConfig((prev) => {
      const exists = prev.selectedColumns.some((c) => c.key === key);
      if (exists) {
        return {
          ...prev,
          selectedColumns: prev.selectedColumns.filter((c) => c.key !== key),
        };
      }
      return {
        ...prev,
        selectedColumns: [...prev.selectedColumns, { key, label: defaultLabel }],
      };
    });
  }

  function handleSelectAllColumns() {
    setConfig((prev) => ({
      ...prev,
      selectedColumns: sourceMeta.columns.map((c) => ({
        key: c.key,
        label:
          prev.selectedColumns.find((sc) => sc.key === c.key)?.label ??
          c.defaultLabel,
      })),
    }));
  }

  function handleClearAllColumns() {
    setConfig((prev) => ({ ...prev, selectedColumns: [] }));
  }

  function handleRenameColumn(key: string, label: string) {
    setConfig((prev) => ({
      ...prev,
      selectedColumns: prev.selectedColumns.map((c) =>
        c.key === key ? { ...c, label } : c
      ),
    }));
  }

  function moveColumn(index: number, delta: -1 | 1) {
    setConfig((prev) => {
      const next = [...prev.selectedColumns];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, selectedColumns: next };
    });
  }

  function handleDropColumn(targetKey: string) {
    if (!draggedColumnKey || draggedColumnKey === targetKey) return;
    setConfig((prev) => {
      const next = [...prev.selectedColumns];
      const fromIdx = next.findIndex((c) => c.key === draggedColumnKey);
      const toIdx = next.findIndex((c) => c.key === targetKey);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, selectedColumns: next };
    });
    setDraggedColumnKey(null);
  }

  function handleAddFilter() {
    const firstField = sourceMeta.columns[0]?.key ?? "full_name";
    const newFilter: ExportFilterCondition = {
      id: `flt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      field: firstField,
      operator: "is",
      value: "",
    };
    setConfig((prev) => ({
      ...prev,
      filters: [...prev.filters, newFilter],
    }));
  }

  function handleUpdateFilter(
    id: string,
    patch: Partial<ExportFilterCondition>
  ) {
    setConfig((prev) => ({
      ...prev,
      filters: prev.filters.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  }

  function handleRemoveFilter(id: string) {
    setConfig((prev) => ({
      ...prev,
      filters: prev.filters.filter((f) => f.id !== id),
    }));
  }

  function toggleGroupBy(field: string) {
    setConfig((prev) => {
      const exists = prev.groupBy.includes(field);
      return {
        ...prev,
        groupBy: exists
          ? prev.groupBy.filter((g) => g !== field)
          : [...prev.groupBy, field],
      };
    });
  }

  const loadPreview = React.useCallback(async () => {
    if (config.selectedColumns.length === 0) {
      toast.error("Select at least one column before previewing.");
      return;
    }
    setIsLoadingPreview(true);
    try {
      const res = await previewCustomExportAction(config);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to load preview.");
        return;
      }
      setPreviewData(res.data);
    } finally {
      setIsLoadingPreview(false);
    }
  }, [config]);

  function goToStep(nextStep: number) {
    if (nextStep > 3 && config.selectedColumns.length === 0) {
      toast.error("Please select at least one column first.");
      return;
    }
    setStep(nextStep);
    if (nextStep === 6) {
      void loadPreview();
    }
  }

  async function handleDownloadExport() {
    if (config.selectedColumns.length === 0) {
      toast.error("Select at least one column to export.");
      return;
    }
    setIsExporting(true);
    try {
      const res = await generateCustomExportDataAction(config);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to generate export.");
        return;
      }
      if (res.data.rows.length === 0) {
        toast.info("No records match your current scope and filters.");
        return;
      }
      if (config.format === "csv") {
        exportCustomDataToCsv(res.data.rows, config);
      } else {
        await exportCustomDataToExcel(res.data.rows, config);
      }
      toast.success(
        `Exported ${res.data.totalCount.toLocaleString()} record(s) to ${config.format.toUpperCase()}.`
      );
    } finally {
      setIsExporting(false);
    }
  }

  async function handleSavePreset(asNew: boolean) {
    const trimmedName = presetNameInput.trim();
    if (!trimmedName) {
      toast.error("Enter a preset name first.");
      return;
    }
    setIsSavingPreset(true);
    try {
      const preset: ExportPreset = {
        id:
          !asNew && activePresetId
            ? activePresetId
            : `preset-${Date.now().toString(36)}`,
        name: trimmedName,
        config,
        updatedAt: new Date().toISOString(),
      };
      const res = await saveExportPresetAction(preset);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Failed to save preset.");
        return;
      }
      setPresets(res.data);
      setActivePresetId(preset.id);
      toast.success(
        asNew ? `Saved preset "${preset.name}".` : `Updated "${preset.name}".`
      );
    } finally {
      setIsSavingPreset(false);
    }
  }

  function handleLoadPreset(id: string) {
    setActivePresetId(id);
    const found = presets.find((p) => p.id === id);
    if (!found) return;
    setPresetNameInput(found.name);
    setConfig({
      ...found.config,
      // Never override locked church scope from a preset
      selectedChurchIds: lockedChurchId
        ? [lockedChurchId]
        : found.config.selectedChurchIds,
    });
    setPreviewData(null);
    toast.success(`Loaded preset "${found.name}".`);
  }

  async function handleDeletePreset() {
    if (!activePresetId) return;
    const res = await deleteExportPresetAction(activePresetId);
    if (!res.success || !res.data) {
      toast.error(res.error ?? "Failed to delete preset.");
      return;
    }
    setPresets(res.data);
    setActivePresetId("");
    setPresetNameInput("");
    toast.success("Deleted export preset.");
  }

  function toggleChurchSelection(churchId: string) {
    setConfig((prev) => {
      const exists = prev.selectedChurchIds.includes(churchId);
      return {
        ...prev,
        selectedChurchIds: exists
          ? prev.selectedChurchIds.filter((id) => id !== churchId)
          : [...prev.selectedChurchIds, churchId],
      };
    });
  }

  function toggleZoneSelection(zoneName: string) {
    setConfig((prev) => {
      const exists = prev.selectedCrossZones.includes(zoneName);
      return {
        ...prev,
        selectedCrossZones: exists
          ? prev.selectedCrossZones.filter((z) => z !== zoneName)
          : [...prev.selectedCrossZones, zoneName],
      };
    });
  }

  function toggleMinistryLevels(ministry: AssignedMinistry) {
    const levels = MINISTRY_TO_LEVELS[ministry];
    setConfig((prev) => {
      const allPresent = levels.every((l) => prev.selectedLevels.includes(l));
      const next = allPresent
        ? prev.selectedLevels.filter((l) => !levels.includes(l))
        : Array.from(new Set([...prev.selectedLevels, ...levels]));
      return { ...prev, selectedLevels: next };
    });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <FileSpreadsheet className="h-6 w-6 text-primary" />
            Custom Export Builder
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            {lockedChurchId && <Lock className="h-3.5 w-3.5 shrink-0" />}
            <span>Scope: {scopeLabel}</span>
          </p>
        </div>

        {/* Saved Presets Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <Select value={activePresetId} onValueChange={handleLoadPreset}>
            <SelectTrigger className="h-9 w-52">
              <Bookmark className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
              <SelectValue placeholder="Load saved preset..." />
            </SelectTrigger>
            <SelectContent>
              {presets.length === 0 ? (
                <SelectItem value="__none__" disabled>
                  No saved presets yet
                </SelectItem>
              ) : (
                presets.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>

          <Input
            value={presetNameInput}
            onChange={(e) => setPresetNameInput(e.target.value)}
            placeholder="Preset name..."
            className="h-9 w-44 text-xs"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSavingPreset}
            onClick={() => handleSavePreset(!activePresetId)}
          >
            <Save className="mr-1.5 h-3.5 w-3.5" />
            {activePresetId ? "Update Preset" : "Save Preset"}
          </Button>
          {activePresetId && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSavingPreset}
                onClick={() => handleSavePreset(true)}
              >
                Save As New
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-destructive"
                onClick={handleDeletePreset}
                aria-label="Delete preset"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </div>

      {/* 7-Step Progress Indicator */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {STEPS.map((s) => {
          const Icon = s.icon;
          const isCurrent = step === s.id;
          const isDone = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => goToStep(s.id)}
              className={cn(
                "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-all cursor-pointer",
                isCurrent
                  ? "border-primary bg-primary/10 text-primary shadow-xs"
                  : isDone
                    ? "border-emerald-500/30 bg-emerald-500/5 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-primary/40"
              )}
            >
              <span
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                  isCurrent
                    ? "bg-primary text-primary-foreground"
                    : isDone
                      ? "bg-emerald-500 text-white"
                      : "bg-muted text-muted-foreground"
                )}
              >
                {isDone ? <Check className="h-3 w-3" /> : s.id}
              </span>
              <Icon className="hidden h-3.5 w-3.5 shrink-0 sm:block" />
              <span className="truncate">{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* Step Content */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Step {step} — {STEPS[step - 1].label}
          </CardTitle>
          <CardDescription>
            {step === 1 &&
              "Choose the ministry dataset you want to customize and export."}
            {step === 2 &&
              "Choose which Satellite Churches, Cross Zones, or Church Levels to include."}
            {step === 3 &&
              "Select, reorder, and optionally rename the columns in your export."}
            {step === 4 &&
              "Combine custom conditions to filter matching records before exporting."}
            {step === 5 &&
              "Organize records with multi-level grouping and sorting."}
            {step === 6 &&
              "Verify the matching record count and inspect sample rows before downloading."}
            {step === 7 &&
              "Choose Excel (.xlsx) or CSV (.csv), customize your filename, and download."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* STEP 1: DATA SOURCE */}
          {step === 1 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(Object.keys(EXPORT_DATA_SOURCES) as ExportDataSourceId[]).map(
                (id) => {
                  const meta = EXPORT_DATA_SOURCES[id];
                  const active = config.dataSource === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleChangeDataSource(id)}
                      className={cn(
                        "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all cursor-pointer",
                        active
                          ? "border-primary bg-primary/10 ring-1 ring-primary"
                          : "border-border bg-card hover:border-primary/40"
                      )}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="font-semibold text-foreground">
                          {meta.label}
                        </span>
                        {active && (
                          <Badge className="text-[10px]">Selected</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {meta.description}
                      </p>
                      <span className="text-[11px] text-muted-foreground">
                        {meta.columns.length} selectable columns
                      </span>
                    </button>
                  );
                }
              )}
            </div>
          )}

          {/* STEP 2: SCOPE */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    {
                      id: "all",
                      title: "All Accessible Data",
                      desc: lockedChurchId
                        ? "All records in your assigned Satellite Church"
                        : "All churches and Cross Zones",
                    },
                    {
                      id: "churches",
                      title: "By Satellite Church",
                      desc: "Select one or more Satellite Churches",
                    },
                    {
                      id: "zones",
                      title: "By Cross Zone",
                      desc: "Select specific Cross Zones",
                    },
                    {
                      id: "levels",
                      title: "By Church Level",
                      desc: "Filter by ministry / life-stage level",
                    },
                  ] as Array<{
                    id: ExportScopeMode;
                    title: string;
                    desc: string;
                  }>
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({ ...prev, scopeMode: mode.id }))
                    }
                    className={cn(
                      "rounded-lg border p-3 text-left transition-all cursor-pointer",
                      config.scopeMode === mode.id
                        ? "border-primary bg-primary/10"
                        : "border-border bg-card hover:border-primary/40"
                    )}
                  >
                    <p className="text-sm font-semibold">{mode.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {mode.desc}
                    </p>
                  </button>
                ))}
              </div>

              {config.scopeMode === "churches" && (
                <div className="grid gap-2 rounded-lg border border-border p-4 sm:grid-cols-2 lg:grid-cols-3">
                  {churches.map((ch) => {
                    const checked = config.selectedChurchIds.includes(ch.id);
                    return (
                      <label
                        key={ch.id}
                        className="flex items-center gap-2.5 rounded-md border border-border/70 px-3 py-2 text-sm cursor-pointer hover:bg-muted/40"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleChurchSelection(ch.id)}
                          className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{ch.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {ch.cross_zones.length} Cross Zone(s)
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              {config.scopeMode === "zones" && (
                <div className="space-y-3 rounded-lg border border-border p-4">
                  {churches.map((ch) => (
                    <div key={ch.id} className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {ch.name}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {ch.cross_zones.map((z) => {
                          const selected = config.selectedCrossZones.includes(
                            z.name
                          );
                          return (
                            <button
                              key={z.id}
                              type="button"
                              onClick={() => toggleZoneSelection(z.name)}
                              className={cn(
                                "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                                selected
                                  ? "border-primary bg-primary/15 text-primary"
                                  : "border-border bg-card hover:bg-muted/50"
                              )}
                            >
                              {z.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {config.scopeMode === "levels" && (
                <div className="space-y-3 rounded-lg border border-border p-4">
                  <div className="flex flex-wrap gap-2">
                    {ASSIGNED_MINISTRIES.map((ministry) => {
                      const levels = MINISTRY_TO_LEVELS[ministry];
                      const active = levels.every((l) =>
                        config.selectedLevels.includes(l)
                      );
                      return (
                        <button
                          key={ministry}
                          type="button"
                          onClick={() => toggleMinistryLevels(ministry)}
                          className={cn(
                            "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                            active
                              ? "border-primary bg-primary/15 text-primary"
                              : "border-border bg-card hover:bg-muted/50"
                          )}
                        >
                          {ministry}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Selected levels:{" "}
                    {config.selectedLevels.length > 0
                      ? config.selectedLevels.join(", ")
                      : `All (${LEVELS.join(", ")})`}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: COLUMNS */}
          {step === 3 && (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Available Columns by Collapsible Category */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold">
                    Available Columns
                  </Label>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleSelectAllColumns}
                    >
                      Select All
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={handleClearAllColumns}
                    >
                      Clear All
                    </Button>
                  </div>
                </div>

                <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                  {categories.map(([category, cols]) => {
                    const isCollapsed = collapsedCategories[category] ?? false;
                    return (
                      <div
                        key={category}
                        className="rounded-lg border border-border bg-card/60"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedCategories((prev) => ({
                              ...prev,
                              [category]: !isCollapsed,
                            }))
                          }
                          className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold cursor-pointer hover:bg-muted/40"
                        >
                          <span>{category}</span>
                          {isCollapsed ? (
                            <ChevronRight className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                        {!isCollapsed && (
                          <div className="grid gap-1.5 border-t border-border/60 p-2.5 sm:grid-cols-2">
                            {cols.map((col) => {
                              const checked = selectedColumnKeys.has(col.key);
                              return (
                                <label
                                  key={col.key}
                                  className="flex items-center gap-2 rounded px-2 py-1 text-xs cursor-pointer hover:bg-muted/50"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      toggleColumn(col.key, col.defaultLabel)
                                    }
                                    className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
                                  />
                                  <span className="truncate">
                                    {col.defaultLabel}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Selected Columns Order & Rename */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold">
                    Selected Export Columns ({config.selectedColumns.length})
                  </Label>
                  <span className="text-xs text-muted-foreground">
                    Drag or use arrows to reorder
                  </span>
                </div>

                <div className="max-h-[420px] space-y-2 overflow-y-auto rounded-lg border border-border p-3">
                  {config.selectedColumns.length === 0 ? (
                    <p className="py-8 text-center text-xs text-muted-foreground">
                      No columns selected. Choose at least one column from the
                      left.
                    </p>
                  ) : (
                    config.selectedColumns.map((col, idx) => (
                      <div
                        key={col.key}
                        draggable
                        onDragStart={() => setDraggedColumnKey(col.key)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropColumn(col.key)}
                        className="flex items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1.5"
                      >
                        <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground" />
                        <Input
                          value={col.label}
                          onChange={(e) =>
                            handleRenameColumn(col.key, e.target.value)
                          }
                          aria-label={`Header name for ${col.key}`}
                          className="h-7 flex-1 text-xs"
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={idx === 0}
                          onClick={() => moveColumn(idx, -1)}
                          aria-label="Move column up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={idx === config.selectedColumns.length - 1}
                          onClick={() => moveColumn(idx, 1)}
                          aria-label="Move column down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: FILTERS */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  All conditions are combined with AND logic.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddFilter}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Filter Condition
                </Button>
              </div>

              {config.filters.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                  No custom filters applied. All records in your selected scope
                  will be included.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {config.filters.map((flt) => {
                    const needsValue =
                      flt.operator !== "is_empty" &&
                      flt.operator !== "is_not_empty";
                    const isDateOp =
                      flt.operator === "date_before" ||
                      flt.operator === "date_after" ||
                      flt.operator === "date_between";

                    return (
                      <div
                        key={flt.id}
                        className="grid gap-2 rounded-lg border border-border bg-card/50 p-3 sm:grid-cols-12 sm:items-center"
                      >
                        <div className="sm:col-span-4">
                          <Select
                            value={flt.field}
                            onValueChange={(v) =>
                              handleUpdateFilter(flt.id, { field: v })
                            }
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {sourceMeta.columns.map((c) => (
                                <SelectItem key={c.key} value={c.key}>
                                  {c.defaultLabel}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="sm:col-span-3">
                          <Select
                            value={flt.operator}
                            onValueChange={(v) =>
                              handleUpdateFilter(flt.id, {
                                operator: v as ExportFilterOperator,
                              })
                            }
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {(
                                Object.keys(
                                  EXPORT_FILTER_OPERATOR_LABELS
                                ) as ExportFilterOperator[]
                              ).map((op) => (
                                <SelectItem key={op} value={op}>
                                  {EXPORT_FILTER_OPERATOR_LABELS[op]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="flex gap-2 sm:col-span-4">
                          {needsValue && (
                            <Input
                              type={isDateOp ? "date" : "text"}
                              value={flt.value}
                              onChange={(e) =>
                                handleUpdateFilter(flt.id, {
                                  value: e.target.value,
                                })
                              }
                              placeholder="Value..."
                              className="h-8 text-xs"
                            />
                          )}
                          {flt.operator === "date_between" && (
                            <Input
                              type="date"
                              value={flt.valueEnd ?? ""}
                              onChange={(e) =>
                                handleUpdateFilter(flt.id, {
                                  valueEnd: e.target.value,
                                })
                              }
                              className="h-8 text-xs"
                            />
                          )}
                        </div>

                        <div className="flex justify-end sm:col-span-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            onClick={() => handleRemoveFilter(flt.id)}
                            aria-label="Remove filter"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* STEP 5: SORT & GROUP */}
          {step === 5 && (
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-3">
                <Label className="text-sm font-semibold">
                  Group By (Multi-level Hierarchy)
                </Label>
                <p className="text-xs text-muted-foreground">
                  Click fields in the order you want records grouped.
                </p>
                <div className="flex flex-wrap gap-2">
                  {sourceMeta.groupableFields.map((field) => {
                    const col = sourceMeta.columns.find((c) => c.key === field);
                    const idx = config.groupBy.indexOf(field);
                    const active = idx >= 0;
                    return (
                      <button
                        key={field}
                        type="button"
                        onClick={() => toggleGroupBy(field)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                          active
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-card hover:bg-muted/50"
                        )}
                      >
                        {active && (
                          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground">
                            {idx + 1}
                          </span>
                        )}
                        {col?.defaultLabel ?? field}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                <Label className="text-sm font-semibold">Sort By</Label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select
                    value={config.sort.field}
                    onValueChange={(field) =>
                      setConfig((prev) => ({
                        ...prev,
                        sort: { ...prev.sort, field },
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {sourceMeta.sortableFields.map((field) => {
                        const col = sourceMeta.columns.find(
                          (c) => c.key === field
                        );
                        return (
                          <SelectItem key={field} value={field}>
                            {col?.defaultLabel ?? field}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>

                  <Select
                    value={config.sort.direction}
                    onValueChange={(dir) =>
                      setConfig((prev) => ({
                        ...prev,
                        sort: {
                          ...prev.sort,
                          direction: dir as "asc" | "desc",
                        },
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="asc">Ascending (A → Z)</SelectItem>
                      <SelectItem value="desc">Descending (Z → A)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 pt-3 border-t border-border/60">
                  <Label className="text-sm font-semibold">
                    No Duplicates (Unique Records)
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Optionally keep only the first matching record per family,
                    household mobile number, or person.
                  </p>
                  <Select
                    value={config.deduplicateBy ?? "none"}
                    onValueChange={(val) =>
                      setConfig((prev) => ({ ...prev, deduplicateBy: val }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {getDeduplicateOptions(config.dataSource).map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: PREVIEW */}
          {step === 6 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3.5 text-xs">
                <div className="space-y-1">
                  <p>
                    <span className="text-muted-foreground">Data Source:</span>{" "}
                    <span className="font-semibold">{sourceMeta.label}</span>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Churches:</span>{" "}
                    <span className="font-medium">
                      {previewData?.appliedChurchNames.join(", ") ||
                        churches.map((c) => c.name).join(", ")}
                    </span>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Cross Zones:</span>{" "}
                    <span className="font-medium">
                      {previewData?.appliedCrossZones.length ??
                        allAvailableZones.length}{" "}
                      zone(s)
                    </span>{" "}
                    &bull;{" "}
                    <span className="text-muted-foreground">Filters:</span>{" "}
                    <span className="font-medium">{config.filters.length}</span>{" "}
                    &bull;{" "}
                    <span className="text-muted-foreground">Columns:</span>{" "}
                    <span className="font-medium">
                      {config.selectedColumns.length}
                    </span>
                    {config.deduplicateBy && config.deduplicateBy !== "none" && (
                      <>
                        {" "}
                        &bull;{" "}
                        <span className="text-primary font-medium">
                          No Duplicates:{" "}
                          {getDeduplicateOptions(config.dataSource).find(
                            (o) => o.value === config.deduplicateBy
                          )?.label ?? config.deduplicateBy}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <Badge variant="secondary" className="text-sm tabular-nums">
                    {isLoadingPreview
                      ? "Counting..."
                      : `${(previewData?.totalCount ?? 0).toLocaleString()} Matching Records`}
                  </Badge>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={loadPreview}
                    disabled={isLoadingPreview}
                  >
                    {isLoadingPreview && (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    )}
                    Refresh
                  </Button>
                </div>
              </div>

              {isLoadingPreview ? (
                <div className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading authorized preview...
                </div>
              ) : !previewData || previewData.rows.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
                  No records match your selected scope and filter criteria.
                </div>
              ) : (
                <div className="max-h-96 overflow-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {config.selectedColumns.map((col) => (
                          <TableHead
                            key={col.key}
                            className="whitespace-nowrap text-xs"
                          >
                            {col.label}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {previewData.rows.map((row, rIdx) => (
                        <TableRow key={rIdx}>
                          {config.selectedColumns.map((col) => {
                            const val = row[col.key];
                            const text =
                              val === null || val === undefined
                                ? "—"
                                : typeof val === "boolean"
                                  ? val
                                    ? "Yes"
                                    : "No"
                                  : String(val) || "—";
                            return (
                              <TableCell
                                key={col.key}
                                className="max-w-[220px] truncate text-xs"
                              >
                                {text}
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}

          {/* STEP 7: EXPORT */}
          {step === 7 && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Export Format</Label>
                  <Select
                    value={config.format}
                    onValueChange={(v) =>
                      setConfig((prev) => ({
                        ...prev,
                        format: v as ExportFormat,
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="xlsx">
                        Excel Workbook (.xlsx)
                      </SelectItem>
                      <SelectItem value="csv">CSV File (.csv)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {config.format === "xlsx" && (
                  <div className="space-y-2">
                    <Label>Worksheet Organization</Label>
                    <Select
                      value={config.sheetSplit}
                      onValueChange={(v) =>
                        setConfig((prev) => ({
                          ...prev,
                          sheetSplit: v as ExcelSheetSplit,
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="single">Single Worksheet</SelectItem>
                        <SelectItem value="by_church">
                          Separate Sheet per Satellite Church
                        </SelectItem>
                        <SelectItem value="by_cross_zone">
                          Separate Sheet per Cross Zone
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="export-filename">File Name</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="export-filename"
                    value={config.fileName}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        fileName: e.target.value,
                      }))
                    }
                    placeholder="GGM_Export"
                  />
                  <Badge variant="outline" className="shrink-0 px-3 py-2">
                    .{config.format}
                  </Badge>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-4">
                <div className="text-xs text-muted-foreground">
                  <p className="font-semibold text-foreground">
                    Ready to download {sourceMeta.label}
                  </p>
                  <p>
                    {config.selectedColumns.length} column(s) &bull;{" "}
                    {config.filters.length} filter(s) &bull; Scope: {scopeLabel}
                  </p>
                </div>
                <Button
                  type="button"
                  size="lg"
                  disabled={isExporting || config.selectedColumns.length === 0}
                  onClick={handleDownloadExport}
                >
                  {isExporting ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="mr-2 h-4 w-4" />
                  )}
                  Download Export
                </Button>
              </div>
            </div>
          )}

          {/* Step Navigation Footer */}
          <div className="flex items-center justify-between border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={step === 1}
              onClick={() => goToStep(Math.max(1, step - 1))}
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back
            </Button>

            {step < 7 && (
              <Button
                type="button"
                onClick={() => goToStep(Math.min(7, step + 1))}
              >
                Continue
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
