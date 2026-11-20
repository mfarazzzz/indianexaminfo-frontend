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

const SAME_STATE = 0;
const SAME_CATEGORY = 1;
const REST = 2;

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

  const candidates: { row: RelatedVacancyRow; bucket: number }[] = [];
  for (const row of rows) {
    const slug = (row.slug ?? "").trim();
    if (!slug) continue;                                     // nothing to link to
    if (slug === currentSlug) continue;                       // never link to itself
    if (isTestSlug(slug)) continue;                           // reference rows stay out
    const bucket = state && row.state === state
      ? SAME_STATE
      : category && row.category === category
        ? SAME_CATEGORY
        : REST;
    candidates.push({ row, bucket });
  }

  // Sort BEFORE de-duplicating: keeping the first of two identical slugs is then decided by the
  // total order, not by the order the caller happened to read the rows in.
  candidates.sort((a, b) => a.bucket - b.bucket || compareForStablePagination(a.row, b.row));

  const seen = new Set<string>();
  const picked: RelatedVacancyRow[] = [];
  for (const { row } of candidates) {
    const slug = row.slug.trim();
    if (seen.has(slug)) continue;
    seen.add(slug);
    picked.push(row);
    if (picked.length >= Math.max(0, limit)) break;
  }
  return picked;
}
