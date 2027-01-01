#!/usr/bin/env node
/**
 * GGM CMS - Dedicated Read-Only Playwright Performance Benchmark Runner
 *
 * Usage:
 *   node scripts/perf-benchmark-runner.mjs --base-url=http://localhost:3000 --samples=3
 *   node scripts/perf-benchmark-runner.mjs --modules=dashboard,cross-zones,calendar --phase=3
 *   node scripts/perf-benchmark-runner.mjs --storage-state=.perf-benchmarks/auth.json
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const MODULES = [
  { id: "dashboard", label: "Dashboard", route: "/" },
  { id: "cross-zones", label: "Cross Zones", route: "/cross-zones", searchTerm: "Juan" },
  { id: "church-levels", label: "Church Levels", route: "/church-levels", searchTerm: "Youth" },
  { id: "attendance", label: "Attendance", route: "/attendance" },
  { id: "calendar", label: "Calendar", route: "/calendar" },
  { id: "ministers", label: "Ministers", route: "/ministers", searchTerm: "Pastor" },
  { id: "reports", label: "Reports", route: "/reports/cross-zones" },
  { id: "report-builder", label: "Report Builder", route: "/reports/builder" },
  { id: "inventory", label: "Inventory", route: "/utilities/inventory", searchTerm: "Chair" },
  { id: "car-scheduling", label: "Car Scheduling", route: "/utilities/car-scheduling" },
  { id: "settings", label: "Settings", route: "/settings" },
];

function parseArgs(argv) {
  const args = {
    baseUrl: process.env.GGM_BASE_URL || "http://localhost:3000",
    samples: 3,
    modules: MODULES.map((m) => m.id),
    phase: "all",
    storageState: process.env.GGM_STORAGE_STATE || "",
    out: path.join(process.cwd(), ".perf-benchmarks", "latest-run.json"),
  };

  for (const raw of argv.slice(2)) {
    if (raw.startsWith("--base-url=")) args.baseUrl = raw.slice("--base-url=".length);
    else if (raw.startsWith("--samples=")) args.samples = Math.max(1, Number(raw.slice("--samples=".length)) || 3);
    else if (raw.startsWith("--modules=")) {
      const ids = raw.slice("--modules=".length).split(",").map((s) => s.trim()).filter(Boolean);
      if (ids.length > 0) args.modules = ids;
    } else if (raw.startsWith("--phase=")) args.phase = raw.slice("--phase=".length);
    else if (raw.startsWith("--storage-state=")) args.storageState = raw.slice("--storage-state=".length);
    else if (raw.startsWith("--out=")) args.out = raw.slice("--out=".length);
  }
  return args;
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function getBuildSha() {
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "unknown";
  }
}

async function main() {
  const args = parseArgs(process.argv);
  let chromium;
  try {
    const pw = await import("playwright");
    chromium = pw.chromium;
  } catch {
    console.error(
      "Playwright is not installed in this environment.\n" +
      "Install it in dev/CI with: npm install -D playwright && npx playwright install chromium"
    );
    process.exit(1);
  }

  const selectedModules = MODULES.filter((m) => args.modules.includes(m.id));
  const selectedPhases =
    args.phase === "all"
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      : [Number(args.phase) || 3];

  const browser = await chromium.launch({ headless: true });
  const contextOptions = {
    viewport: { width: 1440, height: 900 },
    ...(args.storageState && fs.existsSync(args.storageState)
      ? { storageState: args.storageState }
      : {}),
  };

  const results = [];
  const phaseMetrics = [];
  const failedTests = [];

  try {
    for (const mod of selectedModules) {
      const targetUrl = `${args.baseUrl.replace(/\/$/, "")}${mod.route}`;
      const warmDurations = [];
      const searchDurations = [];
      let coldLoadMs = null;
      let jsTransferredKb = null;
      let assetTransferredKb = null;
      let failureError = null;

      // 1. Cold run in isolated context
      const coldContext = await browser.newContext(contextOptions);
      const coldPage = await coldContext.newPage();
      try {
        const t0 = performance.now();
        const resp = await coldPage.goto(targetUrl, { waitUntil: "networkidle", timeout: 45000 });
        if (!resp || resp.status() >= 400) {
          throw new Error(`HTTP ${resp ? resp.status() : "no response"}`);
        }
        coldLoadMs = Number((performance.now() - t0).toFixed(2));

        const resourceStats = await coldPage.evaluate(() => {
          const entries = performance.getEntriesByType("resource");
          let jsBytes = 0;
          let assetBytes = 0;
          for (const e of entries) {
            const bytes = e.transferSize > 0 ? e.transferSize : e.encodedBodySize || 0;
            if (e.name.includes(".js") || e.initiatorType === "script") jsBytes += bytes;
            else assetBytes += bytes;
          }
          return {
            jsKb: jsBytes > 0 ? Number((jsBytes / 1024).toFixed(1)) : null,
            assetKb: assetBytes > 0 ? Number((assetBytes / 1024).toFixed(1)) : null,
          };
        });
        jsTransferredKb = resourceStats.jsKb;
        assetTransferredKb = resourceStats.assetKb;
      } catch (err) {
        failureError = err instanceof Error ? err.message : String(err);
      } finally {
        await coldContext.close();
      }

      // 2. Warm runs in shared context (same workload, read-only)
      if (!failureError) {
        const warmContext = await browser.newContext(contextOptions);
        const warmPage = await warmContext.newPage();
        try {
          for (let i = 0; i < args.samples; i += 1) {
            const t0 = performance.now();
            await warmPage.goto(targetUrl, { waitUntil: "networkidle", timeout: 45000 });
            warmDurations.push(Number((performance.now() - t0).toFixed(2)));

            if (mod.searchTerm) {
              const searchInput = warmPage.locator('input[placeholder*="Search"]').first();
              if ((await searchInput.count()) > 0) {
                const s0 = performance.now();
                await searchInput.fill(mod.searchTerm);
                await warmPage.waitForTimeout(150);
                searchDurations.push(Number((performance.now() - s0).toFixed(2)));
                await searchInput.fill("");
              }
            }
          }
        } catch (err) {
          failureError = err instanceof Error ? err.message : String(err);
        } finally {
          await warmContext.close();
        }
      }

      if (failureError) {
        failedTests.push({ moduleId: mod.id, route: mod.route, error: failureError });
        results.push({
          moduleId: mod.id,
          label: mod.label,
          route: mod.route,
          status: "failed",
          error: failureError,
          coldLoadMs,
          warmMedianMs: null,
          warmP95Ms: null,
          warmWorstMs: null,
          searchMedianMs: null,
          jsTransferredKb,
          assetTransferredKb,
          sampleCount: warmDurations.length,
        });
        continue;
      }

      const warmMedianMs = percentile(warmDurations, 50);
      const warmP95Ms = percentile(warmDurations, 95);
      const warmWorstMs = warmDurations.length ? Math.max(...warmDurations) : null;
      const searchMedianMs = percentile(searchDurations, 50);

      results.push({
        moduleId: mod.id,
        label: mod.label,
        route: mod.route,
        status: "passed",
        coldLoadMs,
        warmMedianMs,
        warmP95Ms,
        warmWorstMs,
        searchMedianMs,
        jsTransferredKb,
        assetTransferredKb,
        sampleCount: warmDurations.length,
      });

      phaseMetrics.push({
        phaseId: 3,
        phaseName: "Phase 3: Component Lazy Loading",
        module: mod.label,
        operation: "Warm Page Load",
        metricName: "Load Duration",
        metricUnit: "ms",
        value: warmMedianMs,
        median: warmMedianMs,
        p95: warmP95Ms,
        worst: warmWorstMs,
        sampleCount: warmDurations.length,
        route: mod.route,
      });

      if (jsTransferredKb !== null) {
        phaseMetrics.push({
          phaseId: 2,
          phaseName: "Phase 2: Bundle Size Reduction",
          module: mod.label,
          operation: "Client JS Transferred",
          metricName: "JS Transferred",
          metricUnit: "KB",
          value: jsTransferredKb,
          median: jsTransferredKb,
          p95: jsTransferredKb,
          worst: jsTransferredKb,
          sampleCount: 1,
          route: mod.route,
        });
      }

      if (assetTransferredKb !== null) {
        phaseMetrics.push({
          phaseId: 9,
          phaseName: "Phase 9: Asset & Font Optimization",
          module: mod.label,
          operation: "Non-JS Assets Transferred",
          metricName: "Asset Size",
          metricUnit: "KB",
          value: assetTransferredKb,
          median: assetTransferredKb,
          p95: assetTransferredKb,
          worst: assetTransferredKb,
          sampleCount: 1,
          route: mod.route,
        });
      }

      if (searchMedianMs !== null) {
        phaseMetrics.push({
          phaseId: 11,
          phaseName: "Phase 11: Search & Filter Optimization",
          module: mod.label,
          operation: "Search Input Response",
          metricName: "Search Duration",
          metricUnit: "ms",
          value: searchMedianMs,
          median: searchMedianMs,
          p95: percentile(searchDurations, 95),
          worst: Math.max(...searchDurations),
          sampleCount: searchDurations.length,
          route: mod.route,
        });
      }
    }
  } finally {
    await browser.close();
  }

  const report = {
    runId: `pw-${Date.now()}`,
    mode: "read-only",
    environment: `${args.baseUrl} (Playwright Chromium)`,
    viewport: "1440x900",
    buildSha: getBuildSha(),
    timestamp: new Date().toISOString(),
    samplesPerModule: args.samples,
    selectedPhases,
    modules: results,
    phaseMetrics,
    failedTests,
  };

  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, JSON.stringify(report, null, 2), "utf8");
  console.log(`Benchmark complete: ${results.filter((r) => r.status === "passed").length}/${results.length} modules passed.`);
  console.log(`Report written to: ${args.out}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
