import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const dir = dirname(fileURLToPath(import.meta.url));
const base = (process.env.LH_BASE || "http://localhost:3104").replace(/\/$/, "");
const label = process.argv[2] || "baseline";
const runs = Number((process.argv.find((a) => a.startsWith("--runs=")) || "--runs=3").split("=")[1]);
const pathsArg = (process.argv.find((a) => a.startsWith("--paths=")) || "").split("=").slice(1).join("=");
const paths = pathsArg
  ? pathsArg.split(";").filter(Boolean)
  : ["/", "/sarkari-naukri/up-swasthya-vibhag-ambulance-driver-2026", "/sarkari-naukri/ssc/ssc-cgl", "/sarkari-naukri"];
const lighthouse = resolve(dir, "..", "..", "node_modules", ".bin", "lighthouse.cmd");
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const round = (value, digits = 0) => Number(value.toFixed(digits));

function runOnce(url, output) {
  const args = [
    url,
    "--only-categories=accessibility,performance",
    "--form-factor=mobile",
    "--throttling-method=simulate",
    "--output=json",
    `--output-path=${output}`,
    "--chrome-flags=--headless=new --no-sandbox --disable-gpu",
    "--quiet",
  ];
  const result = spawnSync(lighthouse, args, { shell: true, encoding: "utf8" });
  if (!existsSync(output)) throw new Error(`no report (exit ${result.status}): ${(result.stderr || "").slice(0, 300)}`);
  const report = JSON.parse(readFileSync(output, "utf8"));
  const audits = report.audits ?? {};
  const finalUrl = report.finalUrl || report.finalDisplayedUrl || "";
  if (result.status !== 0 || report.runtimeError ||
      !Number.isFinite(report.categories?.accessibility?.score) ||
      !Number.isFinite(report.categories?.performance?.score) ||
      !Number.isFinite(audits["largest-contentful-paint"]?.numericValue) ||
      !Number.isFinite(audits["cumulative-layout-shift"]?.numericValue) ||
      audits["document-title"]?.score !== 1 || audits["html-has-lang"]?.score !== 1 ||
      new URL(finalUrl).origin !== new URL(url).origin) {
    throw new Error(`invalid measurement: ${report.runtimeError?.code ?? `exit ${result.status}, final=${finalUrl}`}`);
  }

  const failures = Object.values(audits)
    .filter((audit) => audit && audit.score !== null && audit.score < 1 &&
      (report.categories?.accessibility?.auditRefs ?? []).some((ref) => ref.id === audit.id))
    .map((audit) => ({ id: audit.id, nodes: audit.details?.items?.length ?? 1 }))
    .sort((a, b) => b.nodes - a.nodes);

  const lcpItems = audits["largest-contentful-paint-element"]?.details?.items ?? [];
  const lcpElements = [];
  const phases = [];
  for (const table of lcpItems) {
    for (const item of table.items ?? []) {
      if (item.node) {
        lcpElements.push({
          selector: item.node.selector ?? null,
          snippet: item.node.snippet ?? null,
          nodeLabel: item.node.nodeLabel ?? null,
          boundingRect: item.node.boundingRect ?? null,
        });
      }
      if (item.phase) phases.push({ phase: item.phase, timing: item.timing ?? null, percent: item.percent ?? null });
    }
  }
  const blocking = (audits["render-blocking-resources"]?.details?.items ?? []).map((item) => ({
    url: item.url ?? null,
    totalBytes: item.totalBytes ?? null,
    wastedMs: item.wastedMs ?? null,
  }));
  const network = (audits["network-requests"]?.details?.items ?? []).map((item) => ({
    url: item.url ?? null,
    resourceType: item.resourceType ?? null,
    transferSize: item.transferSize ?? 0,
    startTime: item.startTime ?? null,
    endTime: item.endTime ?? null,
    priority: item.priority ?? null,
  }));
  const topResources = [...network].sort((a, b) => b.transferSize - a.transferSize).slice(0, 8);
  const mainthread = (audits["mainthread-work-breakdown"]?.details?.items ?? []).map((item) => ({
    group: item.groupLabel ?? item.group ?? null,
    duration: item.duration ?? null,
  }));
  const longTasks = (audits["long-tasks"]?.details?.items ?? []).map((item) => ({
    url: item.url ?? null,
    startTime: item.startTime ?? null,
    duration: item.duration ?? null,
  }));

  return {
    lcp: audits["largest-contentful-paint"].numericValue,
    cls: audits["cumulative-layout-shift"].numericValue,
    tbt: audits["total-blocking-time"]?.numericValue ?? 0,
    bytes: audits["total-byte-weight"]?.numericValue ?? 0,
    a11y: report.categories.accessibility.score,
    perf: report.categories.performance.score,
    ttfb: audits["server-response-time"]?.numericValue ?? null,
    lcpElements,
    phases,
    blocking,
    topResources,
    mainthread,
    longTasks,
    failures,
    finalUrl,
  };
}

const out = [];
for (const path of paths) {
  const output = resolve(dir, `_b17_lh_${path.replace(/[^a-z0-9]+/gi, "_") || "home"}.json`);
  const measurements = [];
  for (let i = 0; i < runs; i++) {
    try {
      rmSync(output, { force: true });
      measurements.push(runOnce(base + path, output));
    } catch (error) {
      console.error(`${path} run ${i + 1} failed: ${error.message}`);
    }
  }
  rmSync(output, { force: true });
  if (measurements.length !== runs) {
    out.push({ path, error: `${measurements.length}/${runs} valid runs` });
    continue;
  }
  const sorted = [...measurements].sort((a, b) => a.a11y - b.a11y);
  const representative = [...measurements].sort((a, b) => a.lcp - b.lcp)[Math.floor(runs / 2)];
  const row = {
    path,
    n: runs,
    lcpMs: Math.round(median(measurements.map((m) => m.lcp))),
    cls: Number(median(measurements.map((m) => m.cls)).toFixed(3)),
    tbtMs: Math.round(median(measurements.map((m) => m.tbt))),
    totalKB: Math.round(median(measurements.map((m) => m.bytes)) / 1024),
    a11y: Number(median(measurements.map((m) => m.a11y)).toFixed(2)),
    perf: Number(median(measurements.map((m) => m.perf)).toFixed(2)),
    ttfbMs: representative.ttfb == null ? null : Math.round(representative.ttfb),
    lcpElements: representative.lcpElements,
    lcpPhases: representative.phases,
    renderBlocking: representative.blocking,
    topResources: representative.topResources,
    mainthread: representative.mainthread,
    longTasks: representative.longTasks,
    failures: sorted[Math.floor(sorted.length / 2)].failures,
    finalUrl: measurements[0].finalUrl,
    runs: measurements.map((m) => ({
      lcp: round(m.lcp), cls: round(m.cls, 3), tbt: round(m.tbt), a11y: round(m.a11y, 2), perf: round(m.perf, 2),
    })),
  };
  out.push(row);
  console.log(`${path} LCP=${row.lcpMs}ms CLS=${row.cls} TBT=${row.tbtMs}ms a11y=${row.a11y} perf=${row.perf} total=${row.totalKB}KB TTFB=${row.ttfbMs}ms`);
  console.log(`  LCP element: ${row.lcpElements.map((e) => e.selector || e.snippet || "unknown").join(" | ") || "not reported"}`);
  console.log(`  LCP phases: ${row.lcpPhases.map((p) => `${p.phase}=${Math.round(p.timing)}ms`).join(" ") || "not reported"}`);
  console.log(`  render-blocking=${row.renderBlocking.length} top-resource=${row.topResources[0]?.url ?? "none"} (${row.topResources[0]?.transferSize ?? 0}B)`);
  console.log(`  mainthread=${row.mainthread.map((m) => `${m.group}=${Math.round(m.duration)}ms`).join(" ")}`);
}

const lines = [
  `BATCH17 LIGHTHOUSE ${label} preset=mobile runs=${runs}`,
  ...out.map((row) => row.error ? `${row.path}: ERROR ${row.error}` :
    `${row.path}: LCP=${row.lcpMs}ms CLS=${row.cls} TBT=${row.tbtMs}ms a11y=${row.a11y} perf=${row.perf} total=${row.totalKB}KB TTFB=${row.ttfbMs}ms failures=${row.failures.map((f) => `${f.id}(${f.nodes})`).join(",") || "none"}`),
];
writeFileSync(resolve(dir, `batch17-lighthouse-${label}.txt`), lines.join("\n") + "\n");
writeFileSync(resolve(dir, `batch17-lighthouse-${label}.json`), JSON.stringify(out, null, 2) + "\n");
if (out.some((row) => row.error)) process.exitCode = 1;
