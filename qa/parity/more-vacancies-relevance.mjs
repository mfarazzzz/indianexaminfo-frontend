// qa/parity/more-vacancies-relevance.mjs — owner batch 13, O4a. How RELEVANT are the six
// "More vacancies" links on a vacancy page? Read-only.
//
// Every fact is taken from the HTML a reader gets, never from the data layer: a vacancy page
// names its state via /sarkari-naukri/state/<slug> ("More jobs in ...") and its category via
// /sarkari-naukri/<category> ("More <Category> Recruitment"). The block itself is read from
// data-testid="more-vacancies", so a nav or footer anchor can never be mistaken for it.
//
// The sample is 5 of the top-20 by GSC clicks plus a deterministic spread over every vacancy
// page in the built sitemap (every step-th), so the answer is not an artefact of the head.
//
//   node qa/parity/more-vacancies-relevance.mjs [base]      # default http://localhost:3002
//
// Live-page cost: 15 pages + up to 90 linked pages, all GETs to one origin.
const BASE = process.argv[2] || "http://localhost:3002";
const GSC_TOP5 = [
  "/sarkari-naukri/up-swasthya-vibhag-ambulance-driver-2026",
  "/sarkari-naukri/bihar-mgnrega-rozgar-sewak-2026",
  "/sarkari-naukri/rajasthan-health-dept-radiographer-2026",
  "/sarkari-naukri/west-bengal-gram-panchayat-sahayak-2026",
  "/sarkari-naukri/gujarat-anganwadi-worker-helper-bharti-2026-ahmedabad",
];
const SAMPLE = 15;

const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
const allPaths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const vacancies = allPaths.filter((p) => /^\/sarkari-naukri\/[^/]+$/.test(p));
// Deterministic spread over the whole corpus: every step-th vacancy, skipping duplicates.
const want = SAMPLE - GSC_TOP5.length;
const step = Math.floor(vacancies.length / want);
const spread = [];
for (let i = 0; spread.length < want && i < vacancies.length; i += step) {
  const p = vacancies[i];
  if (!GSC_TOP5.includes(p) && !spread.includes(p)) spread.push(p);
}
const sample = [...GSC_TOP5, ...spread];

const cache = new Map();
async function facts(path) {
  if (cache.has(path)) return cache.get(path);
  const r = await fetch(BASE + path);
  if (r.status !== 200) {
    const v = { status: r.status, state: null, category: null, block: [] };
    cache.set(path, v);
    return v;
  }
  const h = await r.text();
  const state = (h.match(/href="\/sarkari-naukri\/state\/([^"]+)"/) || [])[1] ?? null;
  // React splits the label: `>More <!-- -->Anganwadi Recruitment</a>`.
  const cat = (h.match(/href="\/sarkari-naukri\/([^"/]+)"[^>]*>More\s*(?:<!--[\s\S]*?-->)?\s*[^<]{0,40}?Recruitment/) || [])[1] ?? null;
  const section = h.slice(h.indexOf('data-testid="more-vacancies"'));
  const stop = section.indexOf("</section>");
  const body = stop > 0 ? section.slice(0, stop) : "";
  const block = [...body.matchAll(/<li><a href="\/sarkari-naukri\/([^"]+)"/g)].map((m) => m[1]);
  const v = { status: r.status, state, category: cat, block };
  cache.set(path, v);
  return v;
}

console.log(`sitemap locs=${allPaths.length} vacancy pages=${vacancies.length} sampled=${sample.length}\n`);
let sameState = 0;
let sameCat = 0;
let neither = 0;
let total = 0;
const perPage = [];

for (const p of sample) {
  const cur = await facts(p);
  const rows = [];
  for (const slug of cur.block) {
    const f = await facts(`/sarkari-naukri/${slug}`);
    const s = Boolean(cur.state) && f.state === cur.state;
    const c = !s && Boolean(cur.category) && f.category === cur.category;
    if (s) sameState++;
    else if (c) sameCat++;
    else neither++;
    total++;
    rows.push({ slug, s, c, st: f.state, ct: f.category });
  }
  perPage.push({ p, cur, rows });
  console.log(`${p}`);
  console.log(`   state=${cur.state}  category=${cur.category}  links=${rows.length}`);
  for (const r of rows) {
    const tag = r.s ? "SAME-STATE" : r.c ? "same-cat  " : "OTHER     ";
    console.log(`   ${tag} ${r.slug}  (${r.st} / ${r.ct})`);
  }
  console.log("");
}

console.log(`LINKS=${total} same-state=${sameState} same-category=${sameCat} other=${neither}`);
console.log(`same-state share=${((sameState / total) * 100).toFixed(1)}%  state-or-category share=${(((sameState + sameCat) / total) * 100).toFixed(1)}%`);
const withBlock = perPage.filter((x) => x.rows.length > 0);
const allSix = withBlock.filter((x) => x.rows.length === 6 && x.rows.every((r) => r.s)).length;
const withState = perPage.filter((x) => x.cur.state);
const st = withState.reduce((a, x) => a + x.rows.filter((r) => r.s).length, 0);
const ss = withState.reduce((a, x) => a + x.rows.filter((r) => r.s || r.c).length, 0);
const sn = withState.reduce((a, x) => a + x.rows.length, 0);
console.log(`pages that rendered a block: ${withBlock.length}/${perPage.length}`);
console.log(`among the ${withState.length} pages that HAVE a state: ${st}/${sn} same-state (${((st / sn) * 100).toFixed(1)}%), state-or-category ${ss}/${sn}`);
console.log(`pages whose six links are ALL same-state: ${allSix}/${withBlock.length}`);
console.log(`pages with no state at all: ${perPage.length - withState.length} (${perPage.filter((x) => !x.cur.state).map((x) => x.p).join(", ")})`);
