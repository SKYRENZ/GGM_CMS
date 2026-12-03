"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { cn } from "@/lib/utils";
import {
  buildDuplicateKey,
  downloadImportTemplate,
  parseWorkbookBuffer,
  SUPPORTED_IMPORT_EXTENSIONS,
  validateImportRow,
} from "@/lib/import/people-import";
import {
  checkImportDuplicatesAction,
  executeBulkImportAction,
} from "@/app/(dashboard)/bulk-import/actions";
import type {
  BulkImportResult,
  BulkImportRowPayload,
  DuplicateStrategy,
  ImportField,
  ParsedImportRow,
  ParsedWorkbookInfo,
} from "@/types/import";

type WizardStep = 1 | 2 | 3 | 4;

const STEPS: Array<{ step: WizardStep; title: string; subtitle: string }> = [
  { step: 1, title: "Upload", subtitle: "Select Excel or CSV file" },
  { step: 2, title: "Preview", subtitle: "Inspect parsed records" },
  { step: 3, title: "Validate", subtitle: "Review errors & duplicates" },
  { step: 4, title: "Import", subtitle: "Confirm & save to database" },
];

const PAGE_SIZE = 25;

export function BulkImportWizard() {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [currentStep, setCurrentStep] = React.useState<WizardStep>(1);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isParsing, setIsParsing] = React.useState(false);
  const [isValidating, setIsValidating] = React.useState(false);
  const [isImporting, setIsImporting] = React.useState(false);

  const [workbookInfo, setWorkbookInfo] =
    React.useState<ParsedWorkbookInfo | null>(null);
  const [selectedSheet, setSelectedSheet] = React.useState<string>("__all__");
  const [rows, setRows] = React.useState<ParsedImportRow[]>([]);
  const [duplicateStrategy, setDuplicateStrategy] =
    React.useState<DuplicateStrategy>("skip");
  const [previewPage, setPreviewPage] = React.useState(1);
  const [importResult, setImportResult] =
    React.useState<BulkImportResult | null>(null);

  const applySheetSelection = React.useCallback(
    (info: ParsedWorkbookInfo, sheetKey: string) => {
      if (sheetKey === "__all__") {
        const combined = info.sheetNames.flatMap(
          (name) => info.rowsBySheet[name] ?? []
        );
        setRows(combined);
      } else {
        setRows(info.rowsBySheet[sheetKey] ?? []);
      }
      setPreviewPage(1);
    },
    []
  );

  async function handleFileSelected(file: File) {
    const lowerName = file.name.toLowerCase();
    const isSupported = SUPPORTED_IMPORT_EXTENSIONS.some((ext) =>
      lowerName.endsWith(ext)
    );
    if (!isSupported) {
      toast.error("Unsupported file format. Please upload XLSX, XLS, or CSV.");
      return;
    }

    setIsParsing(true);
    setImportResult(null);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseWorkbookBuffer(buffer, file.name);
      const totalRows = Object.values(parsed.rowsBySheet).reduce(
        (sum, list) => sum + list.length,
        0
      );

      if (totalRows === 0) {
        toast.error(
          "No data rows were found in the uploaded file. Please check the column headers."
        );
        return;
      }

      const defaultSheet =
        parsed.sheetNames.length > 1 ? "__all__" : parsed.sheetNames[0] ?? "__all__";

      setWorkbookInfo(parsed);
      setSelectedSheet(defaultSheet);
      applySheetSelection(parsed, defaultSheet);
      toast.success(`Loaded ${totalRows} rows from ${file.name}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to parse the uploaded file."
      );
    } finally {
      setIsParsing(false);
    }
  }

  function handleSheetChange(value: string) {
    setSelectedSheet(value);
    if (workbookInfo) {
      applySheetSelection(workbookInfo, value);
    }
  }

  async function runValidationAndDuplicateCheck(targetRows: ParsedImportRow[]) {
    setIsValidating(true);
    try {
      const validCandidates = targetRows
        .filter((r) => r.isValid && r.cross_zone && r.level)
        .map((r) => ({
          rowId: r.id,
          full_name: r.full_name,
          cross_zone: r.cross_zone as string,
          level: r.level as string,
        }));

      const dbDupMap = new Map<string, string>();
      if (validCandidates.length > 0) {
        const res = await checkImportDuplicatesAction(validCandidates);
        if (!res.success) {
          toast.error(res.error ?? "Failed to check duplicates.");
          return;
        }
        for (const match of res.data ?? []) {
          dbDupMap.set(match.rowId, match.existingPersonId);
        }
      }

      // Also detect in-file duplicates
      const seenInFile = new Set<string>();
      const updated = targetRows.map((row) => {
        if (!row.isValid || !row.cross_zone || !row.level) {
          return {
            ...row,
            duplicateOfId: null,
            duplicateSource: null,
          };
        }

        const dbMatch = dbDupMap.get(row.id) ?? null;
        if (dbMatch) {
          return {
            ...row,
            duplicateOfId: dbMatch,
            duplicateSource: "database" as const,
          };
        }

        const key = buildDuplicateKey(row.full_name, row.cross_zone, row.level);
        if (seenInFile.has(key)) {
          return {
            ...row,
            duplicateOfId: "in-file",
            duplicateSource: "file" as const,
          };
        }
        seenInFile.add(key);

        return {
          ...row,
          duplicateOfId: null,
          duplicateSource: null,
        };
      });

      setRows(updated);
      setCurrentStep(3);
    } finally {
      setIsValidating(false);
    }
  }

  function applySuggestionFix(
    rowId: string,
    field: ImportField,
    suggestion: string
  ) {
    setRows((prev) => {
      const next = prev.map((row) => {
        if (row.id !== rowId) return row;
        const patched = { ...row };
        if (field === "cross_zone") patched.cross_zone_raw = suggestion;
        if (field === "level") patched.level_raw = suggestion;
        if (field === "status") patched.status_raw = suggestion;
        if (field === "current_action_step")
          patched.current_action_step_raw = suggestion;
        if (field === "gender") patched.gender_raw = suggestion;
        return validateImportRow(patched);
      });
      return next;
    });
    toast.success(`Applied suggestion "${suggestion}"`);
  }

  function applyAllSuggestions() {
    let fixCount = 0;
    const nextRows = rows.map((row) => {
      if (row.isValid) return row;
      let changed = false;
      const patched = { ...row };
      for (const err of row.errors) {
        if (!err.suggestion) continue;
        if (err.field === "cross_zone") {
          patched.cross_zone_raw = err.suggestion;
          changed = true;
          fixCount += 1;
        } else if (err.field === "level") {
          patched.level_raw = err.suggestion;
          changed = true;
          fixCount += 1;
        } else if (err.field === "status") {
          patched.status_raw = err.suggestion;
          changed = true;
          fixCount += 1;
        } else if (err.field === "current_action_step") {
          patched.current_action_step_raw = err.suggestion;
          changed = true;
          fixCount += 1;
        } else if (err.field === "gender") {
          patched.gender_raw = err.suggestion;
          changed = true;
          fixCount += 1;
        }
      }
      return changed ? validateImportRow(patched) : row;
    });

    if (fixCount === 0) {
      toast.info("No automatic suggestions available to apply.");
      return;
    }

    setRows(nextRows);
    toast.success(`Applied ${fixCount} suggested fixes. Re-checking duplicates...`);
    void runValidationAndDuplicateCheck(nextRows);
  }

  // Computed summary counts
  const invalidRows = React.useMemo(
    () => rows.filter((r) => !r.isValid),
    [rows]
  );
  const validRows = React.useMemo(
    () => rows.filter((r) => r.isValid),
    [rows]
  );
  const duplicateRows = React.useMemo(
    () => validRows.filter((r) => r.duplicateOfId !== null),
    [validRows]
  );
  const newRecordRows = React.useMemo(
    () => validRows.filter((r) => r.duplicateOfId === null),
    [validRows]
  );

  const summary = React.useMemo(() => {
    const newCount =
      duplicateStrategy === "import_as_new"
        ? validRows.length
        : newRecordRows.length;
    const dupCount = duplicateRows.length;
    const skippedCount =
      invalidRows.length +
      (duplicateStrategy === "skip" ? duplicateRows.length : 0);
    const updateCount =
      duplicateStrategy === "update"
        ? duplicateRows.filter((r) => r.duplicateSource === "database").length
        : 0;
    const actionStepCount = validRows.filter((r) => {
      if (!r.current_action_step) return false;
      if (r.duplicateOfId && duplicateStrategy === "skip") return false;
      return true;
    }).length;

    return {
      newCount,
      dupCount,
      skippedCount,
      updateCount,
      actionStepCount,
      importableCount: newCount + updateCount,
    };
  }, [
    duplicateRows,
    duplicateStrategy,
    invalidRows.length,
    newRecordRows.length,
    validRows,
  ]);

  const fixableSuggestionsCount = React.useMemo(
    () =>
      invalidRows.reduce(
        (count, row) =>
          count + row.errors.filter((e) => e.suggestion !== null).length,
        0
      ),
    [invalidRows]
  );

  async function handleConfirmImport() {
    if (validRows.length === 0) {
      toast.error("There are no valid rows to import.");
      return;
    }

    const payloads: BulkImportRowPayload[] = validRows.map((r) => ({
      rowId: r.id,
      rowNumber: r.rowNumber,
      sheetName: r.sheetName,
      full_name: r.full_name,
      age: r.age,
      gender: r.gender,
      mobile_number: r.mobile_number,
      social_media: r.social_media,
      cross_zone: r.cross_zone!,
      level: r.level!,
      status: r.status!,
      regular_attendee_date: r.regular_attendee_date,
      salvation_shared_date: r.salvation_shared_date,
      accepted_christ_date: r.accepted_christ_date,
      current_action_step: r.current_action_step,
      action_date: r.action_date,
      remarks: r.remarks,
      duplicateOfId:
        r.duplicateSource === "database" ? r.duplicateOfId : null,
    }));

    setIsImporting(true);
    try {
      const res = await executeBulkImportAction(payloads, duplicateStrategy);
      if (!res.success || !res.data) {
        toast.error(res.error ?? "Bulk import failed.");
        return;
      }

      setImportResult({
        ...res.data,
        skippedCount: res.data.skippedCount + invalidRows.length,
      });
      toast.success(
        `Import complete: ${res.data.createdCount} created, ${res.data.updatedCount} updated.`
      );
    } finally {
      setIsImporting(false);
    }
  }

  function handleReset() {
    setCurrentStep(1);
    setWorkbookInfo(null);
    setSelectedSheet("__all__");
    setRows([]);
    setDuplicateStrategy("skip");
    setPreviewPage(1);
    setImportResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  const totalPreviewPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pagedRows = rows.slice(
    (previewPage - 1) * PAGE_SIZE,
    previewPage * PAGE_SIZE
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Bulk Import
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Import people records and action steps from CROSS ZONES Excel or CSV
            workbooks with preview and validation before saving.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => downloadImportTemplate()}
          >
            <Download className="h-4 w-4" />
            Download Template
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/cross-zones">
              <ArrowLeft className="h-4 w-4" />
              Back to Cross Zones
            </Link>
          </Button>
        </div>
      </div>

      {/* 4-Step Stepper */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {STEPS.map((item) => {
          const isCurrent = currentStep === item.step;
          const isCompleted =
            currentStep > item.step || (item.step === 4 && importResult !== null);

          return (
            <div
              key={item.step}
              className={cn(
                "flex items-center gap-3 rounded-xl border p-3 transition-colors",
                isCurrent
                  ? "border-primary bg-primary/5 shadow-xs"
                  : isCompleted
                  ? "border-emerald-500/30 bg-emerald-500/5"
                  : "border-border bg-card opacity-75"
              )}
            >
              <div
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                  isCurrent
                    ? "bg-primary text-primary-foreground"
                    : isCompleted
                    ? "bg-emerald-600 text-white"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {isCompleted ? <CheckCircle2 className="h-4 w-4" /> : item.step}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{item.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {item.subtitle}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* STEP 1: UPLOAD FILE */}
      {currentStep === 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Step 1: Upload Workbook</CardTitle>
            <CardDescription>
              Supported formats: XLSX, XLS, CSV. Supports multi-sheet CROSS ZONES
              workbooks. Files are only parsed locally for preview—nothing is
              saved until you confirm in Step 4.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void handleFileSelected(dropped);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition-colors",
                isDragging
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/60 hover:bg-muted/30"
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const selected = e.target.files?.[0];
                  if (selected) void handleFileSelected(selected);
                }}
              />
              {isParsing ? (
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Upload className="h-6 w-6" />
                </div>
              )}
              <p className="mt-3 text-sm font-semibold">
                {isParsing
                  ? "Parsing workbook..."
                  : "Click to upload or drag and drop"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Supports .xlsx, .xls, and .csv files
              </p>
            </div>

            {workbookInfo && (
              <div className="flex flex-col gap-4 rounded-xl border border-border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-sm font-semibold">
                      {workbookInfo.fileName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {workbookInfo.sheetNames.length} sheet(s) detected •{" "}
                      {rows.length} record(s) ready for preview
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {workbookInfo.sheetNames.length > 1 && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        Sheet:
                      </span>
                      <Select
                        value={selectedSheet}
                        onValueChange={handleSheetChange}
                      >
                        <SelectTrigger className="w-48">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__all__">
                            All Sheets ({workbookInfo.sheetNames.length})
                          </SelectItem>
                          {workbookInfo.sheetNames.map((name) => (
                            <SelectItem key={name} value={name}>
                              {name} ({workbookInfo.rowsBySheet[name]?.length ?? 0})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <Button
                    type="button"
                    onClick={() => setCurrentStep(2)}
                    disabled={rows.length === 0}
                  >
                    Preview Data
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* STEP 2: PREVIEW DATA */}
      {currentStep === 2 && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Step 2: Preview Data</CardTitle>
              <CardDescription>
                Showing {rows.length} parsed record(s) from{" "}
                {workbookInfo?.fileName}. Review the columns before running
                validation.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCurrentStep(1)}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <Button
                type="button"
                onClick={() => void runValidationAndDuplicateCheck(rows)}
                disabled={isValidating || rows.length === 0}
              >
                {isValidating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Validating...
                  </>
                ) : (
                  <>
                    Validate Data
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">Row</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Level</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Cross Zone</TableHead>
                    <TableHead>Regular Attendee Date</TableHead>
                    <TableHead>Salvation Shared Date</TableHead>
                    <TableHead>Accepted Christ Date</TableHead>
                    <TableHead>Current Action Step</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedRows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {row.rowNumber}
                      </TableCell>
                      <TableCell className="font-medium">
                        {row.full_name || (
                          <span className="text-destructive italic">
                            (Missing)
                          </span>
                        )}
                      </TableCell>
                      <TableCell>{row.level ?? (row.level_raw || "—")}</TableCell>
                      <TableCell>
                        {row.status ?? (row.status_raw || "—")}
                      </TableCell>
                      <TableCell>
                        {row.cross_zone ?? (row.cross_zone_raw || "—")}
                      </TableCell>
                      <TableCell>
                        {row.regular_attendee_date ??
                          (row.regular_attendee_date_raw || "—")}
                      </TableCell>
                      <TableCell>
                        {row.salvation_shared_date ??
                          (row.salvation_shared_date_raw || "—")}
                      </TableCell>
                      <TableCell>
                        {row.accepted_christ_date ??
                          (row.accepted_christ_date_raw || "—")}
                      </TableCell>
                      <TableCell>
                        {row.current_action_step ??
                          (row.current_action_step_raw || "—")}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {totalPreviewPages > 1 && (
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Page {previewPage} of {totalPreviewPages} ({rows.length} total
                  rows)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={previewPage <= 1}
                    onClick={() => setPreviewPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={previewPage >= totalPreviewPages}
                    onClick={() => setPreviewPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* STEP 3: VALIDATION, ERRORS, DUPLICATE HANDLING & SUMMARY */}
      {currentStep === 3 && (
        <div className="space-y-6">
          {/* Import Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>New Records</CardDescription>
                <CardTitle className="text-3xl text-emerald-600 tabular-nums">
                  {summary.newCount}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Ready to insert into people
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Duplicates</CardDescription>
                <CardTitle className="text-3xl text-amber-600 tabular-nums">
                  {summary.dupCount}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Matched by Full Name + Cross Zone + Level
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Skipped</CardDescription>
                <CardTitle className="text-3xl text-muted-foreground tabular-nums">
                  {summary.skippedCount}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {invalidRows.length} invalid row(s)
                {duplicateStrategy === "skip" && summary.dupCount > 0
                  ? ` + ${summary.dupCount} skipped duplicate(s)`
                  : ""}
              </CardContent>
            </Card>
          </div>

          {/* Validation Errors */}
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  {invalidRows.length > 0 ? (
                    <AlertTriangle className="h-5 w-5 text-amber-500" />
                  ) : (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  )}
                  Validation Results
                </CardTitle>
                <CardDescription>
                  {invalidRows.length === 0
                    ? "All rows passed Cross Zone, Level, Status, and Action Step validation."
                    : `${invalidRows.length} row(s) have validation errors. Apply suggestions or invalid rows will be skipped during import.`}
                </CardDescription>
              </div>
              {fixableSuggestionsCount > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={applyAllSuggestions}
                >
                  <Wand2 className="h-4 w-4" />
                  Apply All Suggestions ({fixableSuggestionsCount})
                </Button>
              )}
            </CardHeader>

            {invalidRows.length > 0 && (
              <CardContent className="space-y-3">
                <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
                  {invalidRows.map((row) => (
                    <div
                      key={row.id}
                      className="rounded-lg border border-destructive/30 bg-destructive/5 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="destructive">
                            Row {row.rowNumber}
                          </Badge>
                          {workbookInfo && workbookInfo.sheetNames.length > 1 && (
                            <Badge variant="outline">{row.sheetName}</Badge>
                          )}
                          <span className="text-sm font-semibold">
                            {row.full_name || "(No Name)"}
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 space-y-2">
                        {row.errors.map((err, idx) => (
                          <div
                            key={`${row.id}-${err.field}-${idx}`}
                            className="flex flex-col gap-2 rounded-md bg-background/80 p-2.5 text-sm sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div>
                              <p className="font-medium text-destructive">
                                Invalid {err.label}:{" "}
                                <span className="font-mono">
                                  {err.rawValue || "(empty)"}
                                </span>
                              </p>
                              {err.suggestion ? (
                                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                                  Did you mean:{" "}
                                  <span className="font-semibold text-foreground">
                                    {err.suggestion}
                                  </span>
                                </p>
                              ) : (
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                  {err.message}
                                </p>
                              )}
                            </div>

                            {err.suggestion && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  applySuggestionFix(
                                    row.id,
                                    err.field,
                                    err.suggestion!
                                  )
                                }
                              >
                                Use &ldquo;{err.suggestion}&rdquo;
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            )}
          </Card>

          {/* Duplicate Handling */}
          <Card>
            <CardHeader>
              <CardTitle>Duplicate Handling</CardTitle>
              <CardDescription>
                Duplicates are detected using Full Name + Cross Zone + Level.
                Choose how to handle the {duplicateRows.length} detected
                duplicate(s).
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  {
                    value: "skip",
                    title: "Skip Duplicate",
                    desc: "Keep existing records untouched and skip matching rows.",
                  },
                  {
                    value: "update",
                    title: "Update Existing Record",
                    desc: "Update status, milestone dates, and action step on matching records.",
                  },
                  {
                    value: "import_as_new",
                    title: "Import As New",
                    desc: "Insert all valid rows as new records even if a match exists.",
                  },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setDuplicateStrategy(option.value)}
                  className={cn(
                    "rounded-xl border p-4 text-left transition-colors",
                    duplicateStrategy === option.value
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-border hover:bg-muted/40"
                  )}
                >
                  <p className="text-sm font-semibold">{option.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {option.desc}
                  </p>
                </button>
              ))}
            </CardContent>
          </Card>

          {/* Actions */}
          <div className="flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCurrentStep(2)}
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Preview
            </Button>
            <Button
              type="button"
              onClick={() => setCurrentStep(4)}
              disabled={summary.importableCount === 0}
            >
              Review &amp; Confirm
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 4: CONFIRM IMPORT */}
      {currentStep === 4 && (
        <Card>
          <CardHeader>
            <CardTitle>
              {importResult
                ? "Import Complete"
                : "Step 4: Confirm Database Import"}
            </CardTitle>
            <CardDescription>
              {importResult
                ? "Your records have been saved to people and person_action_steps."
                : "Review the final import summary below before inserting into the database."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {!importResult ? (
              <>
                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="rounded-lg border border-border p-4">
                    <p className="text-xs text-muted-foreground">New Records</p>
                    <p className="mt-1 text-2xl font-bold text-emerald-600 tabular-nums">
                      {summary.newCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-4">
                    <p className="text-xs text-muted-foreground">
                      Records to Update
                    </p>
                    <p className="mt-1 text-2xl font-bold text-blue-600 tabular-nums">
                      {summary.updateCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-4">
                    <p className="text-xs text-muted-foreground">
                      Action Step History
                    </p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      {summary.actionStepCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-4">
                    <p className="text-xs text-muted-foreground">Skipped</p>
                    <p className="mt-1 text-2xl font-bold text-muted-foreground tabular-nums">
                      {summary.skippedCount}
                    </p>
                  </div>
                </div>

                {invalidRows.length > 0 && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-sm text-amber-700 dark:text-amber-300">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>
                      {invalidRows.length} invalid row(s) will be skipped. Only
                      the {summary.importableCount} valid record(s) will be
                      imported.
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCurrentStep(3)}
                    disabled={isImporting}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Validation
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void handleConfirmImport()}
                    disabled={isImporting || summary.importableCount === 0}
                  >
                    {isImporting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Importing Records...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Confirm Import ({summary.importableCount} Records)
                      </>
                    )}
                  </Button>
                </div>
              </>
            ) : (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4">
                    <p className="text-xs text-muted-foreground">
                      Created in People
                    </p>
                    <p className="mt-1 text-2xl font-bold text-emerald-600 tabular-nums">
                      {importResult.createdCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-4">
                    <p className="text-xs text-muted-foreground">
                      Updated Existing
                    </p>
                    <p className="mt-1 text-2xl font-bold text-blue-600 tabular-nums">
                      {importResult.updatedCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-4">
                    <p className="text-xs text-muted-foreground">
                      Action Steps Logged
                    </p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      {importResult.actionStepsCreatedCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border p-4">
                    <p className="text-xs text-muted-foreground">Skipped</p>
                    <p className="mt-1 text-2xl font-bold text-muted-foreground tabular-nums">
                      {importResult.skippedCount}
                    </p>
                  </div>
                </div>

                {importResult.failedRows.length > 0 && (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                    <p className="text-sm font-semibold text-destructive">
                      {importResult.failedRows.length} row(s) failed during
                      database write:
                    </p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                      {importResult.failedRows.map((f, i) => (
                        <li key={i}>
                          Row {f.rowNumber} ({f.fullName}): {f.error}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button type="button" variant="outline" onClick={handleReset}>
                    <RefreshCw className="h-4 w-4" />
                    Import Another File
                  </Button>
                  <Button asChild>
                    <Link href="/cross-zones">View Cross Zones</Link>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
