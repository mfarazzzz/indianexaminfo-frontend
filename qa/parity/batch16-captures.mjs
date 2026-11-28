import puppeteer from "puppeteer-core";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const base = process.argv[2] || "http://localhost:3107";
const label = process.argv[3] || "batch16-final-home";
const chrome = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});
const results = [];
try {
  for (const viewport of [{ width: 360, height: 800 }, { width: 1366, height: 900 }]) {
    const page = await browser.newPage();
    await page.setViewport({ ...viewport, deviceScaleFactor: 1 });
    const response = await page.goto(`${base}/`, { waitUntil: "networkidle2", timeout: 60000 });
    const measurements = await page.evaluate(() => {
      const root = document.documentElement;
      return {
        overflow: root.scrollWidth > root.clientWidth + 1,
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        mainCount: document.querySelectorAll("main").length,
        title: document.title,
        lang: document.documentElement.lang,
        challenge: /Just a moment|Attention Required|Enable JavaScript and cookies/i.test(document.body.innerText),
      };
    });
    const file = resolve(dir, `${label}-${viewport.width}.png`);
    await page.screenshot({ path: file, fullPage: false });
    results.push({ viewport, status: response?.status() ?? 0, file, ...measurements });
    console.log(JSON.stringify(results.at(-1)));
    await page.close();
  }
} finally {
  await browser.close();
}
writeFileSync(resolve(dir, `${label}-captures.json`), JSON.stringify(results, null, 2) + "\n");
