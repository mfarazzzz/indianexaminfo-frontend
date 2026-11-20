# Batch 13 — post-push check, More-vacancies relevance, mobile accessibility, CSP report-only

| phase | verdict |
|---|---|
| V — post-push verification | **BLOCKED** — the owner has not pushed batch 12 |
| O4a — are the six More-vacancies links relevant? | **DONE, no code change made** — the order is already state → category → rest |
| O4b — the last two orphans | **NEEDS A DECISION** — both are editorial links, not code |
| P1 — 360 px audit of the top-20 vacancy pages | **DONE** — 2 colour tokens fixed; tap sizes and 9 px text left to design |
| P2 — what a mobile reader sees first | **DONE** — and it turned up a content gap, not a CSS one |
| C1 — CSP report-only behind a flag | **DONE** — default off, 21 tests, nothing enforced |

No CMS change was made in this batch, so there is nothing to push on the CMS side.

---

## V — blocked on its own precondition

The brief says "run AFTER the owner has pushed batch 12". Batch 12 is committed locally
and **not pushed**:

```
frontend  git ls-remote origin refs/heads/main -> e68796399e9d5a794a4e2cfb09875f85bb1f205b
frontend  local HEAD (batch 12)                -> cfae06a (+ 3 commits this batch)
CMS       git ls-remote origin refs/heads/main -> c2d7f29863b140136c5759a600e04c4647dd01f2
CMS       local HEAD (batch 12)                -> 3a43987
```

So "both latest deployments are the pushed commits (frontend cfae06a, CMS 3a43987)" cannot
be true yet, and it is measured to be false — the live build stamps are the commits from
*before* batch 12:

```
frontend  <meta name="build" content="e687963 dirty 2026-11-08T09:52:31.801Z">
CMS       <meta name="build" content="c2d7f29 dirty 2026-11-08T09:52:45.161Z">
```

There is also **no Hostinger MCP server in this environment** (the servers on offer are
browser-use, extension-market, genui, ide-diagnostics and supabase), so panel-level
"build completed" cannot be read at all; the build stamp above is the substitute, and it is
the stronger evidence anyway because it is what the browser is served.

Everything else in V was measured read-only against the live site, and it says the same
thing from four directions:

| check | live today | after batch 12 is pushed |
|---|---|---|
| `/sitemap.xml` | 200, **873** loc | must stay 873 |
| vacancy detail page shows More vacancies | **false** (8 `/sarkari-naukri/` anchors, as before) | true, 6 new ones |
| top-20 canonical == own URL | 20/20, all 200, all in sitemap | must stay 20/20 |
| live crawl of the real sitemap | **150 orphans**, 0 canonical mismatches, 0 duplicate titles | 2 / 0 / 0 |
| CMS bundle: preview caption, VERIFY_MODE | `Telegram preview (read-only)`, `caption-preview-card`, `VERIFY_MODE`, `verify-mode-submit`, `Mark verified` all **absent** | present / off |

The CMS bundle grep has positive controls in the same file (`Dashboard` and `vacanc` are
**found**), so "absent" means absent from a bundle that was searched properly.

Re-run exactly this after the push: `node qa/parity/crawl-hygiene.mjs
https://www.indianexaminfo.com/sitemap.xml --label=live-postpush`. The number to look for
is 2, not 150.

---

## O4a — the ring is already ordered state → category → rest

`qa/parity/more-vacancies-relevance.mjs`, 15 pages (5 of the top-20 by clicks + 10 spread
one-in-N over every `/sarkari-naukri/{slug}` page in the built sitemap), reading the six
links out of `data-testid="more-vacancies"` and the state/category of each target from the
target page's own HTML:

```
LINKS=84 same-state=63 same-category=3 other=18
same-state share=75.0%  state-or-category share=78.6%
pages that rendered a block: 14/15
among the 11 pages that HAVE a state: 63/66 same-state (95.5%), state-or-category 66/66
pages whose six links are ALL same-state: 10/14
pages with no state at all: 4 (/sarkari-naukri/exam, ...peon-clerk-2026, ...rrb-je-2026-cbt1-result, ...upsc-ifos-2026-prelims-result)
```

The brief's fix condition is "if the ring order is not grouped by state then category".
It is: 66 of 66 links from a page that has a state land in that state or that category, and
63 of those 66 are the same state. `lib/sarkari/relatedVacancies.ts` already buckets
`sameState` → `sameCategory` → `rest` over a ring that starts just after the current page,
which is what keeps the orphan count at 2. **No change was made** — changing a selector
that is already correct would only risk the coverage that O1 bought.

Two data findings behind the 75 % rather than 96 %:

- 4 of 15 sampled pages have no `state` at all, so they cannot produce a same-state link;
  one of them (`/sarkari-naukri/exam`) is a hub that matches the `{slug}` URL shape.
- many rows carry `category = null`; `same-category` can therefore only fire when both the
  page and the target have one, which is why it contributes 3 links and not more.

Both are editorial data, not selection logic.

## O4b — the two orphans need a link, not code

**`/resources`** is a 200 hub with 46 anchors, and **five of them point back to
`/resources` itself** (Exam Pattern, Eligibility, Selection Process, Salary & Pay Scale,
Counselling). It has no inbound link from any other sitemap page. The footer is
CMS-driven (`footerMenu` → `buildColumns`), with `fallbackQuickLinks` used only when the CMS
menu is absent — so "add /resources to the footer" is an editorial data edit in the CMS
footer menu, not a code change.

**`/sarkari-naukri/central-government-jobs/fci-manager`** is a 200 page titled "FCI
Recruitment 2026 - Manager & Other Posts" whose canonical points at its own nested URL. The
pillar above it, `/sarkari-naukri/central-government-jobs`, canonicals *elsewhere* (to
`/sarkari-naukri/exam`) and lists **0** child links, so there is no existing hub that could
take the link without also changing a canonical.

Options, cheapest first — **none implemented**, because the brief allows implementation only
for an "obvious existing hub":

1. Add `/resources` to the CMS footer menu, one item. No code, no sitemap change, no
   canonical change. This is the only one that is genuinely zero-risk.
2. Fix the five self-referential links on `/resources` so they point at their own sections;
   that does not create an inbound link and is a separate defect worth its own item.
3. For `fci-manager`: either fold it into the category pillar's link list (changes what the
   pillar renders and must not disturb its canonical), or let it stay an orphan. Leaving one
   orphan is within the "at or below 2" bar the brief sets.

---

## P1 — 360 px on the top-20 vacancy pages

axe-core at 360×800, before and after, on all twenty (list in
`qa/parity/top_vacancy_pages_gsc_nov2026.csv`, built from the CMS GSC export):

| measure | before | after |
|---|---|---|
| axe violations by rule | `color-contrast` on **20/20** (6 nodes each) | **none** |
| horizontal overflow | 0/20 | 0/20 |
| h1 per page / heading skips | 1 / 0 | 1 / 0 |
| images without alt | 0 of 20 | 0 of 20 |
| tab stops without a focus indicator | 0 of 200 | 0 of 200 |
| tap targets < 44 px | 738 (37/page) | 738 (unchanged — see below) |
| smallest font | 9 px, 40 elements < 12 px | unchanged |

The six contrast nodes on every page were two elements of shared chrome:

- the **NEW** badge: white on `bg-red-500` (#ef4444) is **3.76:1** at 9 px → `bg-red-600`
  (#dc2626) is **4.83:1**;
- the **footer bottom bar**: `text-gray-400` (#9ca3af) on the #1a3c6e footer is **4.31:1**
  at 12 px, failing AA by 0.19 → `text-gray-300`.

Lighthouse (mobile, slow-4G + 4× CPU, median of 3, `qa/parity/lighthouse-a11y.mjs`):

| page | a11y before | a11y after | LCP before → after | CLS |
|---|---|---|---|---|
| up-swasthya-vibhag-ambulance-driver-2026 | 0.96 | 1.00 | 3056 → 3060 ms | 0.000 |
| west-bengal-gram-panchayat-sahayak-2026 | 0.96 | 1.00 | 3056 → 3089 ms | 0.179 |
| gujarat-anganwadi-worker-helper-...-ahmedabad | 0.96 | 1.00 | 3085 → 3086 ms | 0.190 |
| up-asha-bharti-2026-gorakhpur-division | 0.96 | 1.00 | 2931 → 2887 ms | 0.194 |
| up-gramin-dak-sevak-2026-kanpur-division | 0.96 | 1.00 | 3060 → 3054 ms | 0.008 |

All twenty pages score **1.00** after, with no failed accessibility audits, on three runs
each. CLS is identical to the digit on all five compared pages, and median LCP moved
3056 → 3060 ms (+4 ms, 0.1 %): a colour token cannot move layout, and it did not.

**Left alone deliberately — these need a design decision, not a batch:**

- Header controls, on every page: search 34×34, menu 36×36, logo 36×36.
- Footer social icons: 32×32 each.
- Footer bottom-bar links: 16 px tall.
- The NEW badge and the `DATES AWAITED` status chip are 9–10 px text.

All of them clear WCAG 2.2 AA (2.5.8 wants 24×24) but miss the 44 px platform guideline the
brief sets. Enlarging them changes shared chrome on all 873 pages — the header is also the
LCP area on mobile — so it is a design decision with a re-measurement, not a "safe CSS
defect". Each is a one-line change when the owner says go.

## P2 — what a 360 px reader actually sees

`qa/parity/first-screen.mjs`, four of the top-20 pages, first 800 px (`qa/parity/shots/`):

- Top: a thin bar with three social icons, then the logo, a search icon and a menu button.
- Breadcrumb: `Home > … > UP Health Department 10…` (truncated by the ellipsis).
- Two chips and the NEW badge, then the title over three lines at 24 px
  ("UP Health Department 108 Ambulance Driver 2026 – 1,200 Posts"), the Hindi title, then
  organisation · state · category.
- Then the unverified notice: **three lines of Hindi and three lines of English**, 14 px,
  starting at ~393 px from the top — entirely inside the first screen. It reads "This
  information has not yet been verified against the official notification. Please check the
  department's official website before applying."
- Then the Quick Information table (Organisation, Department) and the start of Important
  Dates at ~695 px.

**Is the official source link obvious within the first screen? There is no official source
link at all on these pages.** Measured on all twenty: no `Apply Online`, no
`Official Notification`, no `Application End` row (20/20 absent, by HTML substring on the
served page; the same strings do appear on 27 and 78 of the 144 prerendered pages
elsewhere, so the template is fine — these rows simply have no URLs in the data).

In plain words: the page tells a reader "check the department's official website before
applying" and then gives them nowhere to go. The notice is prominent, honest and correct;
the sentence after it is a dead end. This needs `official_notification_url` (and, where it
exists, `application_url`) filled in for these rows — editorial data, which is the owner's
PARKED work, so it is reported and not touched.

One more thing for the same list: `X-Frame-Options: SAMEORIGIN` and CSP
`frame-ancestors 'none'` disagree. Modern browsers honour `frame-ancestors` and ignore
`X-Frame-Options`, so the site is already un-frameable, but they should not contradict.

---

## C1 — CSP report-only, default off

`config/csp.ts` is now the single source of truth for the policy. The enforced header is
**unchanged, byte for byte**, and a test fails if it ever moves:

```ts
expect(CSP_POLICY).toBe(ENFORCED_BEFORE_REFACTOR);
```

With `CSP_REPORT_ONLY=true` **at build time** the response gains:

```
Content-Security-Policy-Report-Only: <the same directives>; report-uri /api/csp-report; report-to csp; report-sample
Reporting-Endpoints: csp="/api/csp-report"
```

Verified both ways on the local production build: default build sends no report-only header
even when the env var is set at start; a build made with the flag sends both. Next snapshots
`headers()` into `.next/routes-manifest.json`, so the flag needs a rebuild, not a restart —
it cannot be switched on in production by accident.

`POST /api/csp-report` answers **204** with `Cache-Control: no-store` in every case: bad
JSON, oversize body (8 KB, checked before and after reading), over the 60-per-minute
per-process budget, or a valid report. The log line is the whole payload of interest:

```
[csp-report] script-src-elem blocked evil.example.com on www.indianexaminfo.com
```

A directive and two hosts. The `document-uri` in that probe carried `?q=secret123` and a
path; neither appears anywhere in the log or in the summary object (pinned by a test).

### The live header set, and where the host interferes

Read-only GET of a live vacancy page (headers verbatim, sorted):

```
Server: hcdn
platform: hostinger
panel: hpanel
X-Powered-By: Next.js
X-Content-Type-Options: nosniff
X-Frame-Options: SAMEORIGIN
X-XSS-Protection: 1; mode=block
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
Content-Security-Policy: …; base-uri 'self'; form-action 'self',upgrade-insecure-requests
```

The last ten characters are appended by the host: `self',upgrade-insecure-requests`. There
is no semicolon, so the browser parses `form-action` with two source expressions — `'self'`
and the junk token `,upgrade-insecure-requests`. `form-action` still enforces `'self'`; the
junk token is ignored; and `upgrade-insecure-requests` never runs as a directive at all.
That is a hosting-layer defect this batch cannot fix, and it is the one thing to keep in
mind when reading report-only violations: they describe a policy the host has already
altered at the end. Whether the host also rewrites
`Content-Security-Policy-Report-Only` cannot be observed without a deploy that turns the
flag on, which this batch does not do.

Tests: `config/csp.test.ts` (13) and `app/api/csp-report/route.test.ts` (8).

---

## Gates

| gate | frontend |
|---|---|
| `tsc --noEmit` | 0 |
| eslint (changed paths) | 0 errors (3 warnings, all "file ignored" for the qa `.mjs`) |
| tests | **75 files / 867 passed** (batch 12: 73 / 846) |
| `next build` | ok |
| CMS | untouched — no gate needed |

One self-caught defect, recorded because it would have shipped silently: the first draft of
`config/csp.ts` listed `https://www.googletagmanager.com` twice in `script-src`, which would
have changed the enforced header while looking like a pure refactor. The byte-for-byte pin
plus a no-duplicate-sources test now fail on it.
