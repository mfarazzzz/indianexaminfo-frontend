# O1–O3 — vacancy detail pages are no longer orphans (owner batch 12)

Measured on the local production build (`next build` + `next start -p 3002`) with
`qa/parity/crawl-hygiene.mjs`. Nothing in this phase added an indexable page, changed a
canonical, changed a title, or touched the sitemap.

## Result

| run | build | sitemap URLs | orphans | canonical mismatches | duplicate titles |
|---|---|---|---|---|---|
| `crawl-hygiene-local-b4.txt` (28 Oct, batch 11 baseline) | `f5506e5` | 839 | **149** | 0 | 0 |
| `crawl-hygiene-local-b12.txt` (20 Nov, first O1 attempt) | `ebf22bd` | 873 | **140** | 0 | 0 |
| `crawl-hygiene-local-b12b.txt` (20 Nov, O1 as shipped) | `ebf22bd` + ring fix | 873 | **2** | 0 | 0 |

The two survivors are **not vacancy detail pages**:

- `https://www.indianexaminfo.com/resources` — no other page links to the resources hub.
- `https://www.indianexaminfo.com/sarkari-naukri/central-government-jobs/fci-manager` — an
  exam page under a category pillar, not a `{job-slug}` record.

Every `sarkari-naukri/{job-slug}` page now has at least one inbound link from another
sitemap page. Status distribution is `{"200":873}` and there are 0 non-200 URLs, 0 redirect
chains > 1 hop, 0 duplicate `<title>` groups, 0 duplicate meta-description groups and
**0 canonical mismatches**.

## Why there are three rows and not two

The first implementation of O1 took the first six rows of each priority group (same state,
then same category, then the rest). It rendered correctly — six `<a href>` anchors per page
— and it moved the number by almost nothing: **149 → 140**. Every page in a state got the
same six neighbours, so the block put six inbound links on six pages. The corpus is
dominated by one or two states (most of the orphans were Uttar Pradesh rows).

The selector now walks one total order and starts **just after the current page**, so page
N links to N+1…N+6 and every record is linked by the six before it. Same state still comes
first, the order is still clock-free (`compareForStablePagination`), the current page is
still excluded, and the answer for a given page is identical on every regeneration — the
property an ISR page needs. `lib/sarkari/relatedVacancies.test.ts` pins the spread
(`neighbours differ from page to page`, `leaves no record in the corpus without an inbound
link`).

This is the "if a change raises a metric the wrong way, say so" case in a different form: the
first attempt broke nothing but it also fixed nothing, so it was corrected and re-measured
rather than reported as a result.

## Page weight and LCP

Same page on both builds, Lighthouse CLI mobile (slow-4G + 4x CPU simulated), median of 3,
two independent passes (`qa/parity/lighthouse-detail-compare.mjs`, flags identical to
`qa/parity/lighthouse.mjs`):

| | BEFORE `e687963` | AFTER (O1) |
|---|---|---|
| LCP | 3063 / 3064 ms | 3051 / 3068 ms |
| TBT | 51 / 43 ms | 120 / 49 ms |
| CLS | 0.000 | 0.000 |
| transfer | 347 kB | 341 kB |
| HTML document | 23 kB | 24 kB |
| requests | 24 | 23 |
| performance score | 93 | 93 |

LCP, CLS, score and transfer are unchanged within measurement noise. **TBT is noise**: the
first pass showed 51 → 120 ms, the second 43 → 49 ms, and the BEFORE build alone moved
51 ↔ 43 ms between passes. The block adds server-rendered markup only — no JS chunk, no
hydration change — which is why the request count went DOWN, not up.

Server-rendered HTML for the twenty pages in O3 grew by +6.0 kB each (+3.19 % of the HTML
document): six anchors plus their titles and organisation lines.

## O3 — the top-20 GSC vacancy pages are unchanged

No `top_vacancy_pages_gsc_nov2026.csv` exists in either repo, so the list was derived from
the only GSC export on disk, `docs/seo/gsc-pages-2026-09-27.csv` (CMS repo): the 20
`/sarkari-naukri/{job-slug}` paths with the most clicks (186 → 8 clicks). Both builds were
served side by side (`e687963` on :3003, O1 on :3002) and compared with
`qa/parity/title-canonical-compare.mjs`:

```
200/200 titleSame=true canonSame=true bytes 187884->193749 (+5865) links 8->15  ...
PAGES=20 DIFFS=0
TOTAL BYTES 3758701 -> 3878738 (+120037, 3.19%)
```

All 20: HTTP 200 on both builds, identical `<title>`, identical `<link rel="canonical">`,
and exactly seven new in-body links (six vacancies + `/sarkari-naukri/jobs/page/1`). The
pillar `/sarkari-naukri` is deliberately **not** repeated in the block — the breadcrumb and
the Related sidebar already link it twice, and a third anchor would be the duplicate the
brief forbids.
