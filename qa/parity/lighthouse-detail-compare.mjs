// qa/parity/lighthouse-detail-compare.mjs — owner batch 12 (O2). Median-of-3 Lighthouse
// (mobile, slow-4G + 4x CPU simulated) for ONE vacancy detail page on two local production
// builds, with the same flags qa/parity/lighthouse.mjs uses so the numbers sit beside the
// existing qa/parity/lighthouse-*.txt baselines.
//
//   node qa/parity/lighthouse-detail-compare.mjs http://localhost:3003 http://localhost:3002 \
//        /sarkari-naukri/<job-slug> [runs]
//
// Read-only against localhost; writes only a temporary JSON under qa/parity and removes it.
// Run it twice: TBT on a local server is noisy (batch 12 saw the same build move 43 <-> 51 ms
// and a single "after" pass report 120 ms), so one pass is not evidence.
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const dir = dirname(fileURLToPath(import.meta.url));
const LH_CMD = resolve(dir, "..", "..", "node_modules", ".bin", "lighthouse.cmd");

const [beforeBase, afterBase, path, runsArg] = process.argv.slice(2);
if (!beforeBase || !afterBase || !path) {
  console.error("usage: node lighthouse-detail-compare.mjs <beforeBase> <afterBase> <path> [runs]");
  process.exit(2);
}
const RUNS = Number(runsArg || 3);
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function once(url, tmp) {
  rmSync(tmp, { force: true });
  const r = spawnSync(
    LH_CMD,
    [
      url, "--only-categories=performance", "--form-factor=mobile", "--throttling-method=simulate",
      "--output=json", `--output-path=${tmp}`,
      "--chrome-flags=--headless=new --no-sandbox --disable-gpu", "--quiet",
    ],
    { shell: true, encoding: "utf8" },
  );
  if (!existsSync(tmp)) throw new Error(`lighthouse produced no report (exit ${r.status}): ${(r.stderr || "").slice(0, 200)}`);
  const report = JSON.parse(readFileSync(tmp, "utf8"));
  const a = report.audits;
  const reqs = a["network-requests"]?.details?.items ?? [];
  const doc = reqs.find((x) => x.resourceType === "Document");
  return {
    lcp: a["largest-contentful-paint"].numericValue,
    tbt: a["total-blocking-time"].numericValue,
    cls: a["cumulative-layout-shift"].numericValue,
    bytes: a["total-byte-weight"].numericValue,
    requests: reqs.length,
    htmlKb: Math.round((doc?.transferSize || 0) / 1024),
    score: Math.round((report.categories?.performance?.score ?? 0) * 100),
  };
}

for (const [name, base] of [["BEFORE", beforeBase], ["AFTER ", afterBase]]) {
  const tmp = resolve(dir, `_lh_detail_${name.trim().toLowerCase()}.json`);
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    try { runs.push(once(base + path, tmp)); } catch (e) { console.error(`${name} run ${i}: ${e.message}`); }
  }
  rmSync(tmp, { force: true });
  if (runs.length === 0) { console.log(`${name}: all runs failed`); continue; }
  console.log(
    `${name} n=${runs.length}  LCP=${Math.round(median(runs.map((r) => r.lcp)))}ms  ` +
      `TBT=${Math.round(median(runs.map((r) => r.tbt)))}ms  CLS=${median(runs.map((r) => r.cls)).toFixed(3)}  ` +
      `transfer=${Math.round(median(runs.map((r) => r.bytes)) / 1024)}kB  html=${Math.round(median(runs.map((r) => r.htmlKb)))}kB  ` +
      `reqs=${Math.round(median(runs.map((r) => r.requests)))}  perf=${Math.round(median(runs.map((r) => r.score)))}`,
  );
}
