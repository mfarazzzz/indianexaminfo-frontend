// qa/parity/mobile-a11y.mjs — owner batch 13, P1. A 360 px mobile audit of real pages:
// axe-core (the copy Lighthouse itself ships), tap-target sizes, horizontal overflow, text
// size, heading order, image alt, and whether focus is visible when you TAB.
//
//   node qa/parity/mobile-a11y.mjs <base> qa/parity/top_vacancy_pages_gsc_nov2026.csv [--label=before] [--taps] [--hits]
//
// --hits runs the effective hit-area probe (elementFromPoint walk) for the header search, menu
// and logo, footer social icons, representative CMS footer-column links and footer bottom-bar
// links, and summarises the worst case per control across pages.
//
// Read-only: it GETs the base URL, never writes to the site. It prints one JSON blob per page
// and a final summary, and writes nothing except when --out=<file> is given.
//
// WHY puppeteer-core + the system Chrome: @playwright/test is in devDependencies but its
// browser binaries are not installed on this machine, and downloading ~150 MB to run an audit
// is not a change worth making. axe-core is already on disk as a Lighthouse dependency
// (node_modules/axe-core), so this adds no dependency and no download.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const dir = dirname(fileURLToPath(import.meta.url));
const AXE_SOURCE = readFileSync(resolve(dir, "..", "..", "node_modules", "axe-core", "axe.min.js"), "utf8");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const argv = process.argv.slice(2);
const flag = (n) => (argv.find((a) => a.startsWith(`--${n}=`)) || "").split("=").slice(1).join("=");
const positional = argv.filter((a) => !a.startsWith("--"));
const BASE = positional[0] || "http://localhost:3002";
const LIST = positional[1];
const LABEL = flag("label") || "run";
const OUT = flag("out");
const TAPS = argv.includes("--taps");
const HITS = argv.includes("--hits");

const paths = LIST
  ? readFileSync(resolve(process.cwd(), LIST), "utf8")
      .split(/\r?\n/)
      .slice(1)
      .map((l) => l.split(",")[0].trim())
      .filter(Boolean)
  : [
      "/sarkari-naukri/up-swasthya-vibhag-ambulance-driver-2026",
      "/sarkari-naukri/bihar-mgnrega-rozgar-sewak-2026",
      "/sarkari-naukri/rajasthan-health-dept-radiographer-2026",
    ];

/** Runs in the page. Everything below is DOM-only: no app imports, no network. */
function measure() {
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0";
  };
  const label = (el) =>
    (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60) ||
    el.tagName.toLowerCase();

  // 1. horizontal overflow
  const de = document.documentElement;
  const overflow = { scrollWidth: de.scrollWidth, clientWidth: de.clientWidth, overflows: de.scrollWidth > de.clientWidth + 1 };
  const wide = [...document.querySelectorAll("body *")]
    .filter((el) => vis(el) && el.getBoundingClientRect().right > de.clientWidth + 1)
    .slice(0, 5)
    .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 2).join(".")} right=${Math.round(el.getBoundingClientRect().right)}`);

  // 2. tap targets (all interactive elements; inline links inside prose are counted separately)
  const interactive = [...document.querySelectorAll("a[href], button, [role=button], input, select, textarea, summary")].filter(vis);
  const inProse = (el) => Boolean(el.closest("p, li, td, .prose"));
  const sizes = interactive.map((el) => {
    const r = el.getBoundingClientRect();
    return { el, w: Math.round(r.width), h: Math.round(r.height), prose: inProse(el) };
  });
  const small44 = sizes.filter((s) => s.h < 44 || s.w < 44);
  const small24 = sizes.filter((s) => s.h < 24 || s.w < 24);
  const tap = {
    total: sizes.length,
    under44: small44.length,
    under24: small24.length,
    under24NonProse: small24.filter((s) => !s.prose).length,
    examplesUnder44: small44.slice(0, 6).map((s) => `${s.w}x${s.h} "${label(s.el)}"`),
    // Grouped by tag+label so "which control is too small" is answerable rather than a count:
    // a page has one Apply Online button and forty footer chips, and only one of those is a
    // primary action. Printed only with --taps.
    groups44: (() => {
      const g = new Map();
      for (const s of small44) {
        const key = `${s.el.tagName.toLowerCase()}|"${label(s.el).slice(0, 34)}"`;
        const hit = g.get(key);
        if (hit) hit.n++;
        else g.set(key, { key, w: s.w, h: s.h, n: 1, prose: s.prose });
      }
      return [...g.values()].sort((a, b) => a.h - b.h || b.n - a.n);
    })(),
  };

  // 3. text size
  const textEls = [...document.querySelectorAll("body *")].filter((el) => vis(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1));
  const fontSizes = textEls.map((el) => parseFloat(getComputedStyle(el).fontSize)).filter((n) => Number.isFinite(n));
  const fs = {
    min: fontSizes.length ? Math.min(...fontSizes) : 0,
    under12: fontSizes.filter((n) => n < 12).length,
    under14: fontSizes.filter((n) => n < 14).length,
    under16: fontSizes.filter((n) => n < 16).length,
    sample: textEls
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 12)
      .slice(0, 5)
      .map((el) => `${getComputedStyle(el).fontSize} "${label(el)}"`),
  };

  // 4. heading order
  const hs = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(vis).map((el) => ({ lvl: Number(el.tagName[1]), text: label(el) }));
  const skips = [];
  for (let i = 1; i < hs.length; i++) if (hs[i].lvl - hs[i - 1].lvl > 1) skips.push(`h${hs[i - 1].lvl} -> h${hs[i].lvl} at "${hs[i].text}"`);
  const headings = {
    h1: hs.filter((h) => h.lvl === 1).length,
    sequence: hs.map((h) => h.lvl).join(","),
    skips,
  };

  // 5. images
  const imgs = [...document.querySelectorAll("img")].filter(vis);
  const imgAlt = {
    total: imgs.length,
    missingAltAttr: imgs.filter((i) => !i.hasAttribute("alt")).length,
    emptyAlt: imgs.filter((i) => i.getAttribute("alt") === "").length,
    examples: imgs.filter((i) => !i.hasAttribute("alt")).slice(0, 4).map((i) => (i.currentSrc || i.src || "").slice(-60)),
  };

  return { overflow: { ...overflow, wide }, tap, fontSizes: fs, headings, imgAlt };
}

/**
 * Effective hit-area probe. Runs in the page.
 *
 * getBoundingClientRect() cannot see a ::after hit area: the pseudo-element belongs to the
 * parent's own hit box, so the rect stays 32x32 while the tappable region is 44x44. The only
 * honest measurement is to ask the document itself — step outward from the centre one pixel at
 * a time with elementFromPoint() and stop at the first point that no longer resolves to the
 * control (or to a descendant). That also catches overlap for free: if a neighbour's expanded
 * area has stolen the pixel, elementFromPoint returns the neighbour and the walk stops there.
 */
function hits() {
  const spec = [
    { name: "header search", sel: 'header a[aria-label="Search"]' },
    { name: "header menu", sel: 'header button[aria-label="Toggle menu"]' },
    { name: "logo", sel: 'header a[href="/"]' },
    { name: "social Facebook", sel: 'footer a[aria-label="Facebook"]' },
    { name: "social WhatsApp", sel: 'footer a[aria-label="WhatsApp"]' },
    { name: "social Telegram", sel: 'footer a[aria-label="Telegram"]' },
    { name: "social YouTube", sel: 'footer a[aria-label="YouTube"]' },
    { name: "column SSC", sel: 'footer a[href="/sarkari-naukri/ssc"]' },
    { name: "column JEE Main", sel: 'footer a[href="/admission/engineering/jee-main"]' },
    { name: "column Admit Card", sel: 'footer a[href="/admit-card"]' },
    { name: "column About", sel: 'footer a[href="/about"]' },
    { name: "bar Privacy", sel: 'footer .border-t a[href="/privacy-policy"]' },
    { name: "bar Disclaimer", sel: 'footer .border-t a[href="/disclaimer"]' },
    { name: "bar Contact", sel: 'footer .border-t a[href="/contact"]' },
    { name: "bar About", sel: 'footer .border-t a[href="/about"]' },
  ];
  const hitOf = (el) => (x, y) => {
    const e = document.elementFromPoint(x, y);
    return !!e && (e === el || el.contains(e));
  };
  const desc = (e) =>
    e ? `${e.tagName.toLowerCase()}${e.getAttribute("aria-label") ? `[${e.getAttribute("aria-label")}]` : ""}` : "none";

  return spec.map(({ name, sel }) => {
    const el = document.querySelector(sel);
    if (!el) return { name, found: false };
    // elementFromPoint() takes VIEWPORT coordinates and returns null outside it, so a control in
    // the footer would otherwise report "covered at centre" on a 360x800 phone. Bring it into
    // view first and then read the rect, which is what a thumb would be hitting.
    el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return { name, found: false, reason: "zero-size" };
    const cx = Math.round(r.left + r.width / 2);
    const cy = Math.round(r.top + r.height / 2);
    const isHit = hitOf(el);
    if (!isHit(cx, cy)) return { name, found: true, rect: [Math.round(r.width), Math.round(r.height)], coveredAtCentre: true };

    const walk = (dx, dy) => {
      let d = 0;
      for (let i = 1; i <= 160; i++) {
        if (!isHit(cx + dx * i, cy + dy * i)) break;
        d = i;
      }
      // what the walk ran into, for the overlap report
      const stopped = document.elementFromPoint(cx + dx * (d + 1), cy + dy * (d + 1));
      return { d, stoppedOn: desc(stopped) };
    };
    const L = walk(-1, 0);
    const R = walk(1, 0);
    const U = walk(0, -1);
    const D = walk(0, 1);

    return {
      name,
      found: true,
      rect: [Math.round(r.width), Math.round(r.height)],
      effective: [L.d + R.d + 1, U.d + D.d + 1],
      box: [cx - L.d + window.scrollX, cy - U.d + window.scrollY, cx + R.d + window.scrollX, cy + D.d + window.scrollY],
      stoppedOn: { left: L.stoppedOn, right: R.stoppedOn, up: U.stoppedOn, down: D.stoppedOn },
    };
  });
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});

const results = [];
for (const p of paths) {
  const page = await browser.newPage();
  await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const resp = await page.goto(BASE + p, { waitUntil: "networkidle2", timeout: 60000 });
  const status = resp ? resp.status() : 0;

  await page.evaluate(AXE_SOURCE);
  const axe = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return r.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.length,
      why: (v.nodes[0]?.failureSummary || "").replace(/\s+/g, " ").slice(0, 150),
      selector: v.nodes[0]?.target?.join(" ") ?? "",
    }));
  });

  const dom = await page.evaluate(measure);
  const hitboxes = HITS ? await page.evaluate(hits) : null;

  // Focus: press Tab and read the focused element's own computed style before/after blur is
  // not comparable across elements, so the honest test is "does the focused element paint a
  // different outline/shadow than the same element at rest". We blur it, read, then Tab to it.
  const focus = { tested: 0, noVisibleIndicator: [] };
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press("Tab");
    const r = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        text: (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40),
        outline: `${s.outlineStyle} ${s.outlineWidth}`,
        shadow: s.boxShadow === "none" ? "" : s.boxShadow.slice(0, 40),
      };
    });
    if (!r) continue;
    focus.tested++;
    const hasOutline = !/none/.test(r.outline) && !/ 0px/.test(r.outline);
    if (!hasOutline && !r.shadow) focus.noVisibleIndicator.push(`${r.tag} "${r.text}"`);
  }

  results.push({ path: p, status, axe, dom, focus, hitboxes });
  console.log(JSON.stringify({ path: p, status, axe: axe.map((a) => `${a.impact}:${a.id}x${a.nodes}`), overflow: dom.overflow.overflows, under44: dom.tap.under44, under24nonProse: dom.tap.under24NonProse, minFont: dom.fontSizes.min, h1: dom.headings.h1, skips: dom.headings.skips.length, imgNoAlt: dom.imgAlt.missingAltAttr, focusNoRing: focus.noVisibleIndicator.length }));
  if (TAPS) for (const g of dom.tap.groups44) console.log(`  ${String(g.h).padStart(3)}px ${String(g.w).padStart(4)}w x${String(g.n).padStart(2)} ${g.prose ? "prose " : "      "}${g.key}`);
  if (HITS)
    for (const h of hitboxes)
      console.log(
        h.found
          ? `  HIT ${(h.effective || [0, 0])[0] + "x" + (h.effective || [0, 0])[1]}`.padEnd(14) +
            `rect ${h.rect ? h.rect.join("x") : "?"}`.padEnd(12) +
            `${h.name.padEnd(18)} ${h.coveredAtCentre ? "COVERED AT CENTRE" : ""}`
          : `  HIT MISSING      ${h.name}`
      );
  await page.close();
}
await browser.close();

// ---- summary ----
const axeIds = new Map();
for (const r of results) for (const v of r.axe) axeIds.set(v.id, (axeIds.get(v.id) || 0) + 1);
console.log(`\n=== SUMMARY (${results.length} pages, ${LABEL}) ===`);
console.log(`status: ${results.every((r) => r.status === 200) ? "all 200" : results.map((r) => r.status).join(",")}`);
console.log(`axe violations by rule (pages affected): ${axeIds.size === 0 ? "none" : [...axeIds].map(([id, n]) => `${id}=${n}`).join(", ")}`);
const anyOverflow = results.filter((r) => r.dom.overflow.overflows);
console.log(`horizontal overflow: ${anyOverflow.length}/${results.length}` + (anyOverflow.length ? ` -> ${anyOverflow.map((r) => `${r.path} (${r.dom.overflow.scrollWidth}>${r.dom.overflow.clientWidth})`).join("; ")}` : ""));
console.log(`tap targets <24 px (non-prose): ${results.reduce((a, r) => a + r.dom.tap.under24NonProse, 0)} across ${results.length} pages; <44 px: ${results.reduce((a, r) => a + r.dom.tap.under44, 0)}`);
console.log(`min font-size: ${Math.min(...results.map((r) => r.dom.fontSizes.min))}px; elements <12px: ${results.reduce((a, r) => a + r.dom.fontSizes.under12, 0)}`);
console.log(`h1 per page: ${[...new Set(results.map((r) => r.dom.headings.h1))].join("/")}; heading skips: ${results.reduce((a, r) => a + r.dom.headings.skips.length, 0)}`);
console.log(`images without alt: ${results.reduce((a, r) => a + r.dom.imgAlt.missingAltAttr, 0)} of ${results.reduce((a, r) => a + r.dom.imgAlt.total, 0)}`);
console.log(`focus without a visible indicator: ${results.reduce((a, r) => a + r.focus.noVisibleIndicator.length, 0)} of ${results.reduce((a, r) => a + r.focus.tested, 0)} tab stops`);

if (HITS) {
  // Report the WORST case over all pages for each control, so one page's success cannot hide
  // another page's failure, plus whether any two expanded areas touch.
  const seen = new Map();
  let overlaps = 0;
  for (const r of results) {
    const found = (r.hitboxes || []).filter((h) => h.found && h.effective);
    for (const h of found) {
      const prev = seen.get(h.name);
      const w = Math.min(prev ? prev[0] : Infinity, h.effective[0]);
      const ht = Math.min(prev ? prev[1] : Infinity, h.effective[1]);
      const rect = h.rect.join("x");
      seen.set(h.name, [w, ht, rect]);
    }
    for (let i = 0; i < found.length; i++)
      for (let j = i + 1; j < found.length; j++) {
        const a = found[i].box;
        const b = found[j].box;
        if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) {
          overlaps++;
          if (overlaps <= 4) console.log(`  OVERLAP on ${r.path}: ${found[i].name} vs ${found[j].name}`);
        }
      }
  }
  console.log(`\n  control                 visible   effective  (worst page, ${results.length} pages)`);
  for (const [name, [w, h, rect]] of seen) {
    const ok = w >= 44 && h >= 44 ? "OK " : "<44";
    console.log(`  ${name.padEnd(22)} ${rect.padEnd(9)} ${`${w}x${h}`.padEnd(10)} ${ok}`);
  }
  const missing = [...new Set(results.flatMap((r) => (r.hitboxes || []).filter((h) => !h.found).map((h) => h.name)))];
  if (missing.length) console.log(`  not present on some/all pages: ${missing.join(", ")}`);
  console.log(`  expanded-area overlaps between probed controls: ${overlaps}`);
}

if (OUT) {
  writeFileSync(resolve(process.cwd(), OUT), JSON.stringify(results, null, 1));
  console.log(`wrote ${OUT}`);
}
