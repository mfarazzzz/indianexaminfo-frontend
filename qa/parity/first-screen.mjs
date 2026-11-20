// qa/parity/first-screen.mjs — owner batch 13, P1/P2. What a 360 px mobile reader actually
// sees in the FIRST screen of a vacancy page, and how big the things they must tap are.
//
// Reports, per page, at 360x800 (the viewport of a mid-range Android phone):
//   - the vertical position of the page's key blocks: the unverified notice, the dates table,
//     and each action link (Apply Online / Official Notification / result link);
//   - whether each is inside the first screen (top < 800) and where the action links sit
//     relative to the fold;
//   - the tap size of every action link (the >= 44 px criterion, P1);
//   - a PNG of the first screen, so the claim can be checked by eye.
//
//   node qa/parity/first-screen.mjs <base> [path ...] [--out-dir=qa/parity/shots]
//
// Read-only: GET only. Writes PNGs + a JSON summary.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const dir = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const argv = process.argv.slice(2);
const flag = (n) => (argv.find((a) => a.startsWith(`--${n}=`)) || "").split("=").slice(1).join("=");
const positional = argv.filter((a) => !a.startsWith("--"));
const BASE = positional[0] || "http://localhost:3002";
const OUT_DIR = resolve(process.cwd(), flag("out-dir") || "qa/parity/shots");
const paths = positional.slice(1);
if (paths.length === 0) {
  paths.push(
    "/sarkari-naukri/up-swasthya-vibhag-ambulance-driver-2026",
    "/sarkari-naukri/bihar-mgnrega-rozgar-sewak-2026",
    "/sarkari-naukri/rajasthan-health-dept-radiographer-2026",
  );
}
mkdirSync(OUT_DIR, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});

const VIEWPORT = { width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const out = [];
for (const p of paths) {
  const page = await browser.newPage();
  await page.setViewport(VIEWPORT);
  const resp = await page.goto(BASE + p, { waitUntil: "networkidle2", timeout: 60000 });

  const report = await page.evaluate(() => {
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top + window.scrollY), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const text = (el) => (el?.textContent || "").replace(/\s+/g, " ").trim();
    const all = [...document.querySelectorAll("a, button")];
    const action = (re) => all.find((el) => re.test(text(el)) && /bg-|border/.test(String(el.className)));

    // The unverified notice: the Hindi sentence is the one that starts "यह जानकारी".
    const notice = [...document.querySelectorAll("p")].find((el) => text(el).startsWith("यह जानकारी"));
    // The dates table row that carries the closing date.
    const lastDateRow = [...document.querySelectorAll("tr")].find((el) => /Application (End|Last)|Last Date/i.test(text(el)));
    const apply = action(/^Apply Online/);
    const official = action(/^Official Notification/);
    const resultLink = action(/^(Check Result|View Merit List)/);
    const h1 = document.querySelector("h1");
    const applyAbs = apply && getComputedStyle(apply).position !== "static" ? apply.parentElement : null;

    return {
      h1: { text: text(h1).slice(0, 80), ...rect(h1), fontPx: h1 ? getComputedStyle(h1).fontSize : null },
      notice: notice
        ? { ...rect(notice), fontPx: getComputedStyle(notice).fontSize, words: text(notice).split(" ").length, full: text(notice).slice(0, 200) }
        : null,
      noticeVisibleHeight: notice ? Math.max(0, Math.min(window.innerHeight, rect(notice).top + rect(notice).h) - Math.max(0, rect(notice).top)) : 0,
      lastDate: lastDateRow ? { text: text(lastDateRow).slice(0, 60), ...rect(lastDateRow) } : null,
      apply: apply ? { text: text(apply), ...rect(apply) } : null,
      official: official ? { text: text(official), ...rect(official) } : null,
      resultLink: resultLink ? { text: text(resultLink), ...rect(resultLink) } : null,
      scrollY: window.scrollY,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      docHeight: document.documentElement.scrollHeight,
      _applyAbs: Boolean(applyAbs),
    };
  });

  const name = p.replace(/^\/+|\/+$/g, "").replace(/[^a-z0-9]+/gi, "-");
  await page.screenshot({ path: resolve(OUT_DIR, `${name}-first-screen.png`) });
  await page.close();

  const row = { path: p, status: resp ? resp.status() : 0, ...report };
  delete row._applyAbs;
  out.push(row);
  const fold = VIEWPORT.height;
  const where = (r) => (r ? `${r.top < fold ? "above" : "below"} fold (top ${r.top}px${r.top < fold ? `, ${fold - r.top}px visible` : ""})` : "absent");
  console.log(`\n${p}  [${row.status}]  doc ${report.docHeight}px, fold ${fold}px`);
  console.log(`  h1            ${report.h1.text}  (${report.h1.fontPx}, ${report.h1.top}px)`);
  console.log(`  notice        ${report.notice ? `${report.notice.fontPx}, top ${report.notice.top}px, ${report.notice.w}x${report.notice.h}, ${report.noticeVisibleHeight}px of it in the first screen` : "absent (row is verified, or SHOW_UNVERIFIED_NOTICE is off)"}`);
  console.log(`  last date     ${report.lastDate ? `"${report.lastDate.text}" at ${report.lastDate.top}px -> ${where(report.lastDate)}` : "absent"}`);
  for (const key of ["apply", "official", "resultLink"]) {
    const r = report[key];
    console.log(`  ${key.padEnd(13)} ${r ? `"${r.text}" ${r.w}x${r.h} px at ${r.top}px -> ${where(r)}${r.h < 44 ? "  TAP<44" : ""}` : "absent"}`);
  }
}
await browser.close();
writeFileSync(resolve(OUT_DIR, "first-screen.json"), JSON.stringify(out, null, 1));
console.log(`\nwrote ${OUT_DIR}/first-screen.json and ${out.length} PNG(s)`);
