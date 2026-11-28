import puppeteer from "puppeteer-core";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const base = (process.env.BATCH15_BASE_URL ?? "http://localhost:3102").replace(/\/$/, "");
const prefix = process.env.BATCH15_SHOT_PREFIX ?? "batch15-design-final";
const pages = [
  { key: "home", url: "/" },
  { key: "exam", url: "/board-exam/state/cbse/cbse-class-10" },
  { key: "vacancy", url: "/sarkari-naukri/up-swasthya-vibhag-ambulance-driver-2026" },
  { key: "listing", url: "/sarkari-naukri" },
];
const widths = [360, 1366];
const results = [];

await mkdir(here, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
});
try {
  for (const item of pages) {
    for (const width of widths) {
      const page = await browser.newPage();
      await page.setViewport({ width, height: width === 360 ? 800 : 768, deviceScaleFactor: 1 });
      const response = await page.goto(`${base}${item.url}`, { waitUntil: "networkidle2", timeout: 60_000 });
      const evidence = await page.evaluate(() => ({
        overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        mainCount: document.querySelectorAll("main").length,
        challenge: /Just a moment|Enable JavaScript and cookies to continue|Attention Required/i.test(document.body?.innerText ?? ""),
        title: document.title,
      }));
      const file = path.join(here, `${prefix}-${item.key}-${width}.png`);
      await page.screenshot({ path: file, fullPage: true });
      results.push({ key: item.key, url: item.url, width, status: response?.status() ?? null, ...evidence, file: path.basename(file) });
      console.log(`${item.key} ${width} status=${response?.status() ?? "n/a"} overflow=${evidence.overflow} main=${evidence.mainCount} challenge=${evidence.challenge}`);
      await page.close();
    }
  }
} finally {
  await browser.close();
}
await writeFile(path.join(here, `${prefix}-captures.json`), JSON.stringify(results, null, 2) + "\n");
