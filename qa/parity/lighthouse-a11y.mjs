// qa/parity/lighthouse-a11y.mjs — owner batch 13, P1 (mobile/accessibility pass).
//
// Lighthouse CLI (mobile, slow-4G + 4x CPU simulated) against the LOCAL production build
// (next start -p 3002), N passes per URL, reporting the MEDIAN accessibility score, the
// median LCP and CLS, and the axe-derived accessibility failures Lighthouse itself reports.
//
// This is deliberately separate from qa/parity/lighthouse.mjs: that tool measures page
// weight on eight representative URLs and asks for the performance category only. Here the
// question is accessibility on the twenty top vacancy pages, and the categories differ.
//
//   node qa/parity/lighthouse-a11y.mjs <label> [--runs=3] [--limit=20]
//   env LH_BASE=<origin>            # default http://localhost:3002
//   env CHROME_PATH=<chrome.exe>    # a Chrome build Lighthouse can drive
//
// Read-only against localhost; writes only the report + JSON under qa/parity.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const dir = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.LH_BASE || "http://localhost:3002";
const label = process.argv[2] || "after";
const argNum = (name, dflt) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? Number(hit.split("=")[1]) : dflt;
};
const RUNS = argNum("runs", 3);
const LIMIT = argNum("limit", 20);

const LH_CMD = resolve(dir, "..", "..", "node_modules", ".bin", "lighthouse.cmd");
const csv = readFileSync(resolve(dir, "top_vacancy_pages_gsc_nov2026.csv"), "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => line.split(",")[0]);
const paths = process.argv.includes("--paths")
  ? process.argv[process.argv.indexOf("--paths") + 1].split(";")
  : csv.slice(0, LIMIT);

const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function runOnce(url, tmp) {
  const r = spawnSync(
    LH_CMD,
    [
      url,
      "--only-categories=accessibility,performance",
      "--form-factor=mobile",
      "--throttling-method=simulate",
      "--output=json",
      `--output-path=${tmp}`,
      "--chrome-flags=--headless=new --no-sandbox --disable-gpu",
      "--quiet",
    ],
    { shell: true, encoding: "utf8" },
  );
  if (!existsSync(tmp)) throw new Error(`no report (exit ${r.status}): ${(r.stderr || "").slice(0, 200)}`);
  const j = JSON.parse(readFileSync(tmp, "utf8"));
  const a = j.audits;
  // A failed navigation has null category scores and absent metrics, not zero CLS.
  // Refuse it so a stopped server can never produce apparent acceptance evidence.
  if (r.status !== 0 || j.runtimeError ||
      !Number.isFinite(j.categories?.accessibility?.score) ||
      !Number.isFinite(j.categories?.performance?.score) ||
      !Number.isFinite(a?.["largest-contentful-paint"]?.numericValue) ||
      !Number.isFinite(a?.["cumulative-layout-shift"]?.numericValue)) {
    throw new Error(`invalid measurement: ${j.runtimeError?.code ?? `exit ${r.status}`}`);
  }
  // Lighthouse's accessibility category is a set of audits; the ones that failed are the
  // axe rules a reader actually hits. Keep id + how many elements, nothing else.
  const failures = Object.values(a)
    .filter((x) => x && x.score !== null && x.score < 1 && (j.categories?.accessibility?.auditRefs ?? []).some((ref) => ref.id === x.id))
    .map((x) => ({ id: x.id, nodes: x.details?.items?.length ?? 1 }))
    .sort((x, y) => y.nodes - x.nodes);
  return {
    a11y: j.categories?.accessibility?.score ?? 0,
    perf: j.categories?.performance?.score ?? 0,
    lcp: a["largest-contentful-paint"]?.numericValue ?? 0,
    cls: a["cumulative-layout-shift"]?.numericValue ?? 0,
    failures,
  };
}

const out = [];
for (const path of paths) {
  const url = BASE + path;
  const tmp = resolve(dir, `_lha_tmp_${path.replace(/[^a-z0-9]+/gi, "_")}.json`);
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    try {
      rmSync(tmp, { force: true });
      runs.push(runOnce(url, tmp));
    } catch (e) {
      console.error(`${path} run ${i} failed: ${e.message}`);
    }
  }
  rmSync(tmp, { force: true });
  if (runs.length === 0) {
    out.push({ path, url, error: "all runs failed" });
    continue;
  }
  // The failed-audit list of the middle run: the score is the median, so quote the shape
  // of the run at that median rather than the worst one.
  const sorted = [...runs].sort((x, y) => x.a11y - y.a11y);
  const med = {
    path,
    url,
    n: runs.length,
    a11yMedian: Number(median(runs.map((r) => r.a11y)).toFixed(2)),
    a11yRuns: runs.map((r) => Number(r.a11y.toFixed(2))),
    perfMedian: Number(median(runs.map((r) => r.perf)).toFixed(2)),
    lcpMs: Math.round(median(runs.map((r) => r.lcp))),
    cls: Number(median(runs.map((r) => r.cls)).toFixed(3)),
    failures: sorted[Math.floor(sorted.length / 2)].failures,
  };
  out.push(med);
  console.log(
    `${path.padEnd(58)} a11y=${med.a11yMedian} [${med.a11yRuns.join(",")}] LCP=${med.lcpMs}ms CLS=${med.cls} perf=${med.perfMedian}` +
      (med.failures.length ? `  fail: ${med.failures.map((f) => `${f.id}(${f.nodes})`).join(" ")}` : ""),
  );
}

const ok = out.filter((m) => !m.error);
const lines = [
  `LIGHTHOUSE ACCESSIBILITY ${label} (${new Date().toISOString()})  mobile slow-4G + 4x CPU, median of ${RUNS}`,
  `pages=${ok.length}  a11y median-of-medians=${ok.length ? median(ok.map((m) => m.a11yMedian)).toFixed(2) : "n/a"}` +
    `  LCP median=${ok.length ? Math.round(median(ok.map((m) => m.lcpMs))) : "n/a"}ms` +
    `  CLS max=${ok.length ? Math.max(...ok.map((m) => m.cls)).toFixed(3) : "n/a"}`,
  "",
];
for (const m of out) {
  if (m.error) {
    lines.push(`${m.path}: ${m.error}`);
    continue;
  }
  lines.push(
    `${m.path}  [${m.url}]  (n=${m.n})\n  a11y=${m.a11yMedian} (runs ${m.a11yRuns.join(", ")})  perf=${m.perfMedian}  LCP=${m.lcpMs}ms  CLS=${m.cls}` +
      (m.failures.length ? `\n  failed audits: ${m.failures.map((f) => `${f.id} [${f.nodes}]`).join("  ")}` : "\n  failed audits: none"),
  );
}
const report = lines.join("\n");
writeFileSync(resolve(dir, `lighthouse-a11y-${label}.txt`), report + "\n");
writeFileSync(resolve(dir, `lighthouse-a11y-${label}.json`), JSON.stringify(out, null, 2));
console.log("\n" + report);
if (out.some((m) => m.error || m.n !== RUNS)) process.exitCode = 1;
