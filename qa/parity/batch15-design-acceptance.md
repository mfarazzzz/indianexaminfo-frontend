# Batch 15 — design acceptance

## Method and evidence

- Baseline: eight full-page live captures at exactly 360 px and 1366 px, named `qa/parity/batch15-design-<page>-<width>.png`.
- Final: the same eight captures against the clean local production build, named `qa/parity/batch15-design-final-<page>-<width>.png`.
- Repro script: `qa/parity/batch15-design-capture.mjs`. Machine-readable results: `batch15-design-captures.json` and `batch15-design-final-captures.json`.
- Approved/target references:
  - `indianexaminfo-cms/docs/design/exam-page-mock.html` — mobile-first exam-page target, 360/1366 readability, attested links only, no empty shells.
  - `indianexaminfo-cms/docs/design/product-ux-investigation.md` §2.3 — answer-first order per page type; vacancy key facts/actions; listing “Open now” proposal.
  - `indianexaminfo-frontend/docs/status/mobile-and-csp-batch-13.md` — measured 360 px accessibility rules and the shared tap-target items explicitly left for a design decision.

Final local capture result:

```text
home 360 status=200 overflow=0 main=1 challenge=false
home 1366 status=304 overflow=0 main=1 challenge=false
exam 360 status=200 overflow=0 main=1 challenge=false
exam 1366 status=304 overflow=0 main=1 challenge=false
vacancy 360 status=200 overflow=0 main=1 challenge=false
vacancy 1366 status=304 overflow=0 main=1 challenge=false
listing 360 status=200 overflow=0 main=1 challenge=false
listing 1366 status=304 overflow=0 main=1 challenge=false
```

Severity: **High** = a reader can make a wrong decision or cannot complete the main task; **Medium** = material usability/accessibility issue; **Low** = polish or consistency.

## Differences and disposition

| Page / width | Real difference from the target notes | Severity | Disposition |
|---|---|---|---|
| Home, 360 | The page remains a very long stack of category, listing, blog and date blocks; the approved low-literacy note calls for a minimal first screen. | High | **Owner decision** — information architecture, not a safe CSS patch. |
| Home, 360 | Header search/menu controls and footer links remain below the 44 px platform guideline recorded in the approved mobile note. | Medium | **Owner decision** — shared chrome affects every page and mobile LCP. |
| Home, 360 | The bilingual consent banner covers the bottom of the viewport until the reader chooses. Both choices have equal prominence. | Low | Expected consent behavior; no change. |
| Home, 1366 | “India’s Most Trusted Exam Information Portal” is a self-awarded claim, not a neutral description. | High | **Owner decision** — brand/trust wording. |
| Home, both | Quick-access links still include hubs that can be empty; the approved investigation proposes gating/removing empty hubs. | High | **Owner decision** — navigation and SEO policy, not visual-only. |
| Exam, both | Baseline showed an empty Important Links shell when no extra attested link existed. The final local page shows only the real official website row. | Medium | **Fixed safely** — attested-only empty-shell rule; no guessed link. |
| Exam, both | Status/date hierarchy, quick facts, dates table, related exams and sticky desktop sidebar follow the exam mock’s shape. | Low | Accepted; no change. |
| Exam, both | Some bilingual section headings still contain Hindi text without a `lang="hi"` wrapper. | Medium | **Partial** — the legal/contact/vacancy text is marked, but a repo-wide heading-language pass remains. |
| Vacancy, both | Baseline rendered empty Important Dates and Important Links cards. Final captures remove both shells. | High | **Fixed safely** — no empty promise and no invented action. |
| Vacancy, both | Organization and Department repeated the same value. Final Quick Information has one row. | Medium | **Fixed safely** — duplicate row suppressed only when values match. |
| Vacancy, both | Hindi title/notice had no language marker; Quick Information labels were `<td>` without row-header semantics. | Medium | **Fixed safely** — `lang="hi"` and `<th scope="row">` added. |
| Vacancy, both | The page tells readers to check the official website, but this row still has no application URL, end date or official-notification URL. | High | **Blocked by parked editorial data** — no safe visual fix can create a missing source or date. |
| Vacancy, 360 | NEW/status text and shared header/footer controls remain small. | Medium | **Owner decision** — same shared sizing decision as home. |
| Listing, both | “361 active listings” implied every row was open. Final copy says “361 published listings.” | High | **Fixed safely** — wording now matches the actual query. |
| Listing, both | Default tab remains All; the approved proposal is Open now, but current status/date data is not reliable enough to make that the default silently. | High | **Owner decision** — requires the date/status editorial cleanup first. |
| Listing, both | No qualification filter or “closing within 7 days” toggle. | Medium | **Owner decision** — product scope and data modeling. |
| Listing, both | Row/hairline layout, category wrap, pagination and desktop state sidebar are consistent; no overflow at either width. | Low | Accepted; no change. |

## Safe fixes shipped

Commit `68d284f`:

- Suppressed duplicate vacancy department rows.
- Added Hindi language markers to vacancy title/notice.
- Added row-header semantics to vacancy Quick Information.
- Changed the listing count from “active” to “published.”
- Removed nested `<main>` landmarks from listing, vacancy and exam templates; the root layout remains the single main landmark.
- Kept the existing no-empty-shell behavior for dates/links and pinned it with tests.

## Needs an owner decision

1. Approve a simpler homepage information architecture and removal/gating of empty quick-access hubs.
2. Approve neutral homepage trust wording in place of “India’s Most Trusted Exam Information Portal.”
3. Approve larger shared header/footer tap targets and larger 9–10 px status badges, followed by a fresh LCP/accessibility measurement.
4. Decide whether `/sarkari-naukri` should default to **Open now** after the vacancy date/status cleanup.
5. Keep the missing vacancy dates/official/apply links as parked editorial work, or explicitly unblock that content work.

No parked editorial content was changed.
