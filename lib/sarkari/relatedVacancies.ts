/**
 * relatedVacancies.ts — which records a vacancy detail page links to (owner batch 12, O1).
 *
 * WHY THIS EXISTS. The batch-11 crawl left 149 orphan URLs and 148 of them were vacancy detail
 * pages (/sarkari-naukri/{job-slug}): in the sitemap, reachable from nothing. Batch 4's paginated
 * list fixed the hub → record direction, but nothing pointed record → record, so a reader who
 * arrived from a search result had no way into the rest of the corpus, and a link-following crawl
 * that reached such a page once never saw it linked again.
 *
 * WHAT IT MUST NOT DO. This creates no page, adds nothing to the sitemap, touches no canonical
 * and changes no title. It only decides which existing published records a page points at.
 *
 * THE ORDER is fixed HERE, not inherited from the caller's list order, and it is CLOCK-FREE
 * (compareForStablePagination): the detail route is ISR with revalidate=600, so a comparator
 * that asked "is this deadline still in the future?" would hand the same page a different set of
 * six neighbours every ten minutes. Same-state first, then same-category, then the rest of the
 * corpus — each group in the stable order, and the slug tiebreak makes the whole thing total, so
 * a duplicate slug in the input cannot change the answer.
 *
 * WHY THE SELECTION IS A RING, NOT THE TOP OF EACH GROUP. The first version took the first six
 * rows of the same-state group and was measured doing almost nothing: every page in a state got
 * the SAME six links, so the crawl that scored batch 11's 149 orphans only fell to 140. The
 * corpus is dominated by one or two states (most of those orphans are Uttar Pradesh rows), so
 * "top six of the state" put six inbound links on six pages and left the rest untouched. The
 * selection now starts just AFTER the current page in one total order and takes the next six, so
 * page N links to N+1..N+6 and every record is linked by the six before it. Different pages get
 * different neighbours; the answer for a given page is still identical on every regeneration.
 */
import { isTestSlug } from "@/lib/testContent";
import { compareForStablePagination, type VacancyOrderRow } from "./listing";

/** The block is six links. More turns a detail page into a directory and dilutes each anchor. */
export const MAX_RELATED_VACANCIES = 6;

/**
 * The minimum this module needs beside the pagination fields. Kept narrow on purpose so the
 * selection can be unit-tested without a full sarkari_naukri record — SarkariNaukriItem
 * satisfies it structurally.
 */
export interface RelatedVacancyRow extends VacancyOrderRow {
  title: string;
  organization?: string | null;
  state?: string | null;
  category?: string | null;
}

/** The canonical flat URL of a vacancy detail page — the only shape these links may use. */
export function vacancyHref(slug: string): string {
  return `/sarkari-naukri/${slug}`;
}

export interface RelatedVacancyOwner {
  slug: string;
  state?: string | null;
  category?: string | null;
}

/**
 * Pick up to `limit` other published records for the "More vacancies" block.
 *
 * Excluded, always: the current page itself (a self-link is not a navigation aid), any
 * `zz-test-` reference row (those never appear in an aggregate surface), an empty slug, and a
 * repeated slug. `rows` is expected to be the published read — the caller is the only place that
 * can know publication state, and this function never re-ranks on it.
 */
export function selectRelatedVacancies(
  current: RelatedVacancyOwner,
  rows: readonly RelatedVacancyRow[],
  limit: number = MAX_RELATED_VACANCIES,
): RelatedVacancyRow[] {
  const currentSlug = (current.slug ?? "").trim();
  const state = (current.state ?? "").trim();
  const category = (current.category ?? "").trim();
  const cap = Math.max(0, limit);
  if (cap === 0) return [];

  // 1. ONE ordered corpus: non-empty slug, no `zz-test-` row, one row per slug (first kept).
  const seen = new Set<string>();
  const corpus: RelatedVacancyRow[] = [];
  for (const row of rows) {
    const slug = (row.slug ?? "").trim();
    if (!slug || isTestSlug(slug) || seen.has(slug)) continue;
    seen.add(slug);
    corpus.push(row);
  }
  corpus.sort(compareForStablePagination);

  // 2. Start just AFTER the current page in that order and wrap around, so the six neighbours
  //    differ from page to page instead of being the same six for every page in a state. The
  //    current row stays IN the corpus here only so its position can be found; the rotation
  //    below is what excludes it, and the guard inside the loop is belt-and-braces.
  const selfIndex = currentSlug ? corpus.findIndex((r) => (r.slug ?? "").trim() === currentSlug) : -1;
  const start = selfIndex >= 0 ? selfIndex + 1 : 0;
  const ring = start === 0 ? corpus : [...corpus.slice(start), ...corpus.slice(0, start)];

  // 3. Bucket in ring order: same state first, then same category, then the rest.
  const sameState: RelatedVacancyRow[] = [];
  const sameCategory: RelatedVacancyRow[] = [];
  const rest: RelatedVacancyRow[] = [];
  for (const row of ring) {
    if ((row.slug ?? "").trim() === currentSlug) continue; // never link to itself
    if (state && row.state === state) sameState.push(row);
    else if (category && row.category === category) sameCategory.push(row);
    else rest.push(row);
  }

  return [...sameState, ...sameCategory, ...rest].slice(0, cap);
}
