// qa/parity/cls-observer.mjs — name the elements that actually shift (owner batch 14, L1).
//
// Why this exists next to cls-trace.mjs: Lighthouse's `layout-shift-elements` audit came back
// EMPTY on three top-20 vacancy pages whose CLS is 0.179-0.194 — the score is real, the
// attribution is not there. So ask Chrome directly: a PerformanceObserver on "layout-shift"
// with `sources`, which gives the element, its old and new box, and the moment it moved.
// Lighthouse answers HOW MUCH under throttling; this answers WHICH, under the same 4x CPU and
// a slow-4G-shaped link so the swap is slow enough to be seen.
//
// cls-trace.mjs drives @playwright/test's chromium, whose binaries are not installed on this
// machine. This one drives the installed Chrome through puppeteer-core, which is.
//
//   CPU_THROTTLE=4 NET_KBPS=1600 node qa/parity/cls-observer.mjs <label> <base> [/path ...]
//
// Read-only. Writes qa/parity/cls-observer-<label>.txt.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import puppeteer from "puppeteer-core";

const dir = dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] || "run";
const BASE = (process.argv[3] || "http://localhost:3002").replace(/\/+$/, "");
const PATHS = process.argv.slice(4).length
  ? process.argv.slice(4)
  : [
      "/sarkari-naukri/west-bengal-gram-panchayat-sahayak-2026",
      "/sarkari-naukri/gujarat-anganwadi-worker-helper-bharti-2026-ahmedabad",
      "/sarkari-naukri/up-asha-bharti-2026-gorakhpur-division",
    ];
const CPU_THROTTLE = Number(process.env.CPU_THROTTLE || 4);
const NET_KBPS = Number(process.env.NET_KBPS || 1600);
// Lighthouse's mobile viewport is 412x823; the same page can wrap differently at 360, and a
// font swap only moves text when the line breaks change. Both widths are therefore measured.
const VW = Number(process.env.VW || 360);
const VH = Number(process.env.VH || 740);
// BLOCK_FONTS=1 starts Chrome with --disable-remote-fonts: no webfont is ever fetched, so the
// page renders in its fallback faces from first paint and no swap can occur. (Request
// interception was tried first and silently did not block anything — the fonts were still
// fetched, which is why this uses the browser flag instead.)
const BLOCK_FONTS = process.env.BLOCK_FONTS === "1";
// CSS_OVERRIDE swaps one font variable for a system face before first paint, so only that one
// inside a run. e.g. CSS_OVERRIDE="html{--font-merriweather:Georgia}"
const CSS_OVERRIDE = process.env.CSS_OVERRIDE || "";
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const OBSERVER = `
window.__shifts = [];
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) {
    window.__shifts.push({
      score: Number(e.value.toFixed(6)),
      recent: !!e.hadRecentInput,
      time: Math.round(e.startTime),
      sources: (e.sources || []).map((s) => {
        const n = s.node;
        const cls = n ? String(n.className || "").split(" ").filter(Boolean) : [];
        return {
          sel: n ? n.tagName.toLowerCase() + (cls.length ? "." + cls.slice(0, 3).join(".") : "") : "(detached)",
          id: (n && n.id) || "",
          text: n && n.textContent ? n.textContent.trim().replace(/\\s+/g, " ").slice(0, 48) : "",
          from: [Math.round(s.previousRect.top), Math.round(s.previousRect.height), Math.round(s.previousRect.width)],
          to: [Math.round(s.currentRect.top), Math.round(s.currentRect.height), Math.round(s.currentRect.width)],
        };
      }),
    });
  }
}).observe({ type: "layout-shift", buffered: true });
// A second observer for the two things most likely to move content: fonts finishing, and any
// node inserted after first paint (banner, notice, ad slot, consent bar).
window.__marks = [];
document.addEventListener("DOMContentLoaded", () => window.__marks.push(["DOMContentLoaded", Math.round(performance.now())]));
window.addEventListener("load", () => window.__marks.push(["load", Math.round(performance.now())]));
`;

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars", ...(BLOCK_FONTS ? ["--disable-remote-fonts"] : [])],
});
const report = [];
for (const path of PATHS) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: VW, height: VH, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument(OBSERVER);
  if (CSS_OVERRIDE) {
    await page.evaluateOnNewDocument(`
      const add = () => {
        if (!document.documentElement || window.__cssDone) return;
        window.__cssDone = 1;
        const s = document.createElement("style");
        s.textContent = ${JSON.stringify(CSS_OVERRIDE)};
        document.documentElement.appendChild(s);
      };
      add();
      new MutationObserver(add).observe(document, { childList: true, subtree: true });
    `);
  }
  const cdp = await page.createCDPSession();
  if (CPU_THROTTLE > 0) await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_THROTTLE });
  if (NET_KBPS > 0) {
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: (NET_KBPS * 1024) / 8,
      uploadThroughput: (NET_KBPS * 1024) / 8,
    });
  }
  await page.goto(BASE + path, { waitUntil: "load", timeout: 180000 });
  // page.waitForTimeout was removed in this puppeteer version; wait the old way.
  await new Promise((r) => setTimeout(r, 8000));
  const { shifts, marks, fonts } = await page.evaluate(async () => {
    await document.fonts.ready;
    const f = performance.getEntriesByType("resource")
      .filter((r) => /\.woff2?|\.ttf/.test(r.name))
      .map((r) => ({ file: r.name.split("/").pop(), start: Math.round(r.startTime), end: Math.round(r.responseEnd) }));
    return { shifts: window.__shifts, marks: window.__marks, fonts: f };
  });
  const total = shifts.filter((x) => !x.recent).reduce((s, x) => s + x.score, 0);
  const totalAll = shifts.reduce((s, x) => s + x.score, 0);
  report.push({ path, total: Number(total.toFixed(4)), totalIncludingRecentInput: Number(totalAll.toFixed(4)), marks, fonts, shifts });
  console.log(`\n${path}  CLS(observer)=${total.toFixed(4)}  entries=${shifts.length}  (cpu ${CPU_THROTTLE}x, net ${NET_KBPS}kb/s, ${VW}x${VH}${BLOCK_FONTS ? ", fonts blocked" : ""}${CSS_OVERRIDE ? `, override ${CSS_OVERRIDE}` : ""})`);
  console.log(`  including had_recent_input shifts: ${totalAll.toFixed(4)}  (${shifts.filter((x) => x.recent).length} of ${shifts.length} entries were flagged had_recent_input)`);
  console.log(`  marks: ${marks.map((m) => `${m[0]}@${m[1]}ms`).join("  ")}`);
  console.log(`  font fetches: ${fonts.map((f) => `${f.file} ${f.start}-${f.end}ms`).join("  |  ") || "none"}`);
  for (const s of shifts.sort((a, b) => b.score - a.score).slice(0, 8)) {
    console.log(`  ${s.score.toFixed(5)} @${s.time}ms${s.recent ? "  [had_recent_input]" : ""}`);
    for (const x of s.sources) {
      console.log(`      ${x.sel}${x.id ? `#${x.id}` : ""}  "${x.text}"  top ${x.from[0]}->${x.to[0]}  h ${x.from[1]}->${x.to[1]}  w ${x.from[2]}->${x.to[2]}`);
    }
  }
  await ctx.close();
}
await browser.close();
writeFileSync(resolve(dir, `cls-observer-${label}.txt`), JSON.stringify(report, null, 2) + "\n");
console.log(`\nwrote qa/parity/cls-observer-${label}.txt`);
