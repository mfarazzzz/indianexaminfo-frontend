// qa/parity/title-canonical-compare.mjs — owner batch 12 (O3). Serves the SAME paths from two
// local production builds and proves they are identical in the metadata a crawl/Google sees:
// HTTP status, <title> and <link rel="canonical">, plus the raw HTML weight and the number of
// in-body /sarkari-naukri/ anchors (which is what O1 changed).
//
//   git worktree add ../fe-before <commit>      # serve the old build on :3003
//   node qa/parity/title-canonical-compare.mjs http://localhost:3003 http://localhost:3002 \
//        /sarkari-naukri/slug-one /sarkari-naukri/slug-two ...
//
// It imports nothing from the app and never writes; exit code 0 = every path matched.
import process from "node:process";

const [beforeBase, afterBase, ...paths] = process.argv.slice(2);
if (!beforeBase || !afterBase || paths.length === 0) {
  console.error("usage: node title-canonical-compare.mjs <beforeBase> <afterBase> <path> [path...]");
  process.exit(2);
}

const titleOf = (h) => {
  const m = h.match(/<title>([\s\S]*?)<\/title>/);
  return m ? m[1].replace(/&amp;/g, "&").trim() : null;
};
const canonicalOf = (h) => {
  const m =
    h.match(/<link[^>]+rel="canonical"[^>]*href="([^"]+)"/) ||
    h.match(/<link[^>]+href="([^"]+)"[^>]*rel="canonical"/);
  return m ? m[1] : null;
};
const countLinks = (h) => (h.match(/href="\/sarkari-naukri\//g) || []).length;

const rows = [];
for (const p of paths) {
  const [rb, ra] = await Promise.all([fetch(beforeBase + p), fetch(afterBase + p)]);
  const [hb, ha] = await Promise.all([rb.text(), ra.text()]);
  rows.push({
    path: p,
    status: `${rb.status}/${ra.status}`,
    titleSame: titleOf(hb) === titleOf(ha),
    canonSame: canonicalOf(hb) === canonicalOf(ha),
    bytesBefore: Buffer.byteLength(hb),
    bytesAfter: Buffer.byteLength(ha),
    linksBefore: countLinks(hb),
    linksAfter: countLinks(ha),
  });
}

let bad = 0;
for (const r of rows) {
  const d = r.bytesAfter - r.bytesBefore;
  const flag = r.status !== "200/200" || !r.titleSame || !r.canonSame ? " <<< DIFF" : "";
  if (flag) bad++;
  console.log(
    `${r.status} titleSame=${r.titleSame} canonSame=${r.canonSame} ` +
      `bytes ${r.bytesBefore}->${r.bytesAfter} (${d >= 0 ? "+" : ""}${d}) ` +
      `links ${r.linksBefore}->${r.linksAfter} ${r.path}${flag}`,
  );
}
const sumB = rows.reduce((a, r) => a + r.bytesBefore, 0);
const sumA = rows.reduce((a, r) => a + r.bytesAfter, 0);
console.log(`\nPAGES=${rows.length} DIFFS=${bad}`);
console.log(`TOTAL BYTES ${sumB} -> ${sumA} (${sumA - sumB >= 0 ? "+" : ""}${sumA - sumB}, ${(((sumA - sumB) / sumB) * 100).toFixed(2)}%)`);
console.log(`AVG BYTES ${Math.round(sumB / rows.length)} -> ${Math.round(sumA / rows.length)}`);
process.exit(bad === 0 ? 0 : 1);
