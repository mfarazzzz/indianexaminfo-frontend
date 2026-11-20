import { jobPageHref } from "@/lib/sarkari/vacancyPages";
import { vacancyHref, type RelatedVacancyRow } from "@/lib/sarkari/relatedVacancies";

/**
 * MoreVacancies — the crawlable "More vacancies" block on a vacancy detail page
 * (owner batch 12, O1).
 *
 * WHY PLAIN <a href>. These anchors exist for a crawl that follows links and does not run
 * JavaScript (the batch-11 measurement: 148 vacancy pages with no in-link anywhere). A plain
 * anchor is the exact thing such a crawl reads, and it keeps the block independent of the
 * client router — the cost is a full document navigation on click, which is the honest trade
 * for a navigation aid that must be visible in the server HTML.
 *
 * Renders NOTHING when the block would be empty. There is no "no other vacancies" message:
 * an empty block is not a content claim, and a page whose sibling read failed must look exactly
 * like a page with nothing to suggest rather than telling the reader the corpus is empty.
 */
export function MoreVacancies({ items }: { items: readonly RelatedVacancyRow[] }) {
  if (items.length === 0) return null;

  return (
    <section
      data-testid="more-vacancies"
      aria-labelledby="more-vacancies-heading"
      className="bg-card border border-border rounded-lg overflow-hidden mb-6"
    >
      <div className="bg-gray-50 px-4 py-2 border-b border-border">
        <h2 id="more-vacancies-heading" className="font-heading font-semibold text-sm text-gray-800">
          More vacancies
        </h2>
      </div>

      <ul className="divide-y divide-border">
        {items.map((v) => (
          <li key={v.slug}>
            <a href={vacancyHref(v.slug)} className="block px-4 py-2.5 hover:bg-gray-50/50">
              <span className="text-sm font-medium text-gray-900">{v.title}</span>
              {v.organization && (
                <span className="mt-0.5 block text-xs text-gray-500">{v.organization}</span>
              )}
            </a>
          </li>
        ))}
      </ul>

      {/* The paginated list is the crawlable spine (batch 4, K5). /sarkari-naukri itself is
          already linked twice on this page (breadcrumb + Related sidebar), so it is NOT
          repeated here — a duplicate in-link is what this block avoids elsewhere. */}
      <p className="px-4 py-2 text-xs">
        <a href={jobPageHref(1)} className="text-primary hover:underline">
          Browse every vacancy, 20 to a page →
        </a>
      </p>
    </section>
  );
}
