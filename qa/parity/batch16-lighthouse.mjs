import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const dir = dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.LH_BASE || "http://localhost:3103").replace(/\/$/, "");
const label = process.argv[2] || "baseline";
const preset = (process.argv.find((a) => a.startsWith("--preset=")) || "--preset=mobile").split("=")[1];
const runs = Number((process.argv.find((a) => a.startsWith("--runs=")) || "--runs=3").split("=")[1]);
const pathsArg = (process.argv.find((a) => a.startsWith("--paths=")) || "").split("=").slice(1).join("=");
const paths = pathsArg
  ? pathsArg.split(";").filter(Boolean)
  : ["/", "/sarkari-naukri/ssc/ssc-cgl", "/sarkari-naukri/up-swasthya-vibhag-ambulance-driver-2026", "/sarkari-naukri", "/blog/exam-prep/clat-2026-preparation-strategy"];
const lh = resolve(dir, "..", "..", "node_modules", ".bin", "lighthouse.cmd");
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

function runOnce(url, output) {
  const args = [
    url,
    "--only-categories=accessibility,performance",
    ...(preset === "desktop" ? ["--preset=desktop"] : ["--form-factor=mobile", "--throttling-method=simulate"]),
    "--output=json",
    `--output-path=${output}`,
    "--chrome-flags=--headless=new --no-sandbox --disable-gpu",
    "--quiet",
  ];
  const result = spawnSync(lh, args, { shell: true, encoding: "utf8" });
  if (!existsSync(output)) throw new Error(`no report (exit ${result.status}): ${(result.stderr || "").slice(0, 200)}`);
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
  return {
    lcp: audits["largest-contentful-paint"].numericValue,
    cls: audits["cumulative-layout-shift"].numericValue,
    tbt: audits["total-blocking-time"]?.numericValue ?? 0,
    bytes: audits["total-byte-weight"]?.numericValue ?? 0,
    a11y: report.categories.accessibility.score,
    perf: report.categories.performance.score,
    finalUrl,
    failures,
  };
}

const out = [];
for (const path of paths) {
  const output = resolve(dir, `_b16_lh_${path.replace(/[^a-z0-9]+/gi, "_") || "home"}.json`);
  const measurements = [];
  for (let i = 0; i < runs; i++) {
    try {
      rmSync(output, { force: true });
      measurements.push(runOnce(BASE + path, output));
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
  const row = {
    path,
    n: runs,
    lcpMs: Math.round(median(measurements.map((m) => m.lcp))),
    cls: Number(median(measurements.map((m) => m.cls)).toFixed(3)),
    tbtMs: Math.round(median(measurements.map((m) => m.tbt))),
    totalKB: Math.round(median(measurements.map((m) => m.bytes)) / 1024),
    a11y: Number(median(measurements.map((m) => m.a11y)).toFixed(2)),
    perf: Number(median(measurements.map((m) => m.perf)).toFixed(2)),
    failures: sorted[Math.floor(sorted.length / 2)].failures,
    finalUrl: measurements[0].finalUrl,
    runs: measurements,
  };
  out.push(row);
  console.log(`${path} LCP=${row.lcpMs}ms CLS=${row.cls} TBT=${row.tbtMs}ms a11y=${row.a11y} perf=${row.perf} total=${row.totalKB}KB${row.failures.length ? ` fail=${row.failures.map((f) => `${f.id}(${f.nodes})`).join(" ")}` : ""}`);
}

const lines = [
  `BATCH16 LIGHTHOUSE ${label} preset=${preset} runs=${runs}`,
  ...out.map((row) => row.error ? `${row.path}: ERROR ${row.error}` :
    `${row.path}: LCP=${row.lcpMs}ms CLS=${row.cls} TBT=${row.tbtMs}ms a11y=${row.a11y} perf=${row.perf} total=${row.totalKB}KB failures=${row.failures.map((f) => `${f.id}(${f.nodes})`).join(",") || "none"}`),
];
writeFileSync(resolve(dir, `batch16-lighthouse-${label}.txt`), lines.join("\n") + "\n");
writeFileSync(resolve(dir, `batch16-lighthouse-${label}.json`), JSON.stringify(out, null, 2) + "\n");
if (out.some((row) => row.error)) process.exitCode = 1;
