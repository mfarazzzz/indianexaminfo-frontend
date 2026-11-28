import type { Metadata } from "next";
import Link from "next/link";
import { getAllSarkariNaukri, getCategoryList } from "@/services/sarkariNaukriService";
import { sarkariCategoryLabel } from "@/lib/sarkari/categories";
import type { SarkariNaukriItem } from "@/services/sarkariNaukriService";
import { getTodayIST } from "@/services/examService";
import { getRegionsWithRecords } from "@/services/regionService";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { AdSlot } from "@/components/ads/AdSlot";
import { buildExamMetadata } from "@/lib/seo/metadata";
import { buildPageKeywords, getCurrentYear } from "@/lib/seo/keywords";
import { siteConfig } from "@/config/site";
import { SARKARI_LABELS } from "@/lib/sarkari/labels";
import { filterHubLinks } from "@/lib/hubs/contentHubs";
import { latestContentDate } from "@/lib/exam/lastUpdated";
import { SarkariNaukriList } from "@/components/sarkari-naukri/SarkariNaukriList";
import { VacancyListTrail } from "@/components/sarkari-naukri/VacancyListTrail";
import { jobPageHref, vacancyPageCount, VACANCY_PAGE_SIZE } from "@/lib/sarkari/vacancyPages";
import { isTestSlug } from "@/lib/testContent";

export const revalidate = 1800;

const YEAR = getCurrentYear();

// ── Sort helpers ───────────────────────────────────────────────────────────
// Urgency bucket: lower = higher priority on the listing.
// application-open and admit-card-released are most actionable for the reader.
const STATUS_PRIORITY: Record<string, number> = {
  "application-open":    0,
  "admit-card-released": 1,
  "exam-scheduled":      2,
  "notified":            2,
  "upcoming":            3,
  "answer-key-released": 4,
  "interview-scheduled": 4,
  "merit-list-released": 5,
  "result-declared":     6,
  "application-closed":  7,
  "completed":           8,
  "cancelled":           9,
};

function urgencyBucket(item: SarkariNaukriItem): number {
  return STATUS_PRIORITY[item.status] ?? 5;
}

/** Sort: featured first, then by urgency bucket, then by nearest future deadline,
 *  then by updatedAt for items with no upcoming deadline. */
function sortByUrgency(items: SarkariNaukriItem[]): SarkariNaukriItem[] {
  const now = Date.now();
  return [...items].sort((a, b) => {
    // Featured always first
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;

    const aBucket = urgencyBucket(a);
    const bBucket = urgencyBucket(b);
    if (aBucket !== bBucket) return aBucket - bBucket;

    // Within the same bucket, nearest deadline first. G2: result_date is seed
    // data (unverified) — not used for ordering.
    const aDeadline = a.applicationEndDate ?? a.examDate;
    const bDeadline = b.applicationEndDate ?? b.examDate;
    if (aDeadline && bDeadline) {
      const aT = new Date(aDeadline).getTime();
      const bT = new Date(bDeadline).getTime();
      // Future deadlines sort ascending (nearest first);
      // past dates sort descending (most recent first).
      const aFuture = aT >= now;
      const bFuture = bT >= now;
      if (aFuture && bFuture) return aT - bT;
      if (!aFuture && !bFuture) return bT - aT;
      return aFuture ? -1 : 1; // future before past
    }
    if (aDeadline) return -1;
    if (bDeadline) return 1;

    // Fall back to recency
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}
export const metadata: Metadata = buildExamMetadata({
  pageType: "pillar",
  title: `Sarkari Naukri ${YEAR} — Latest Government Jobs & Bharti India`,
  description: `Latest Sarkari Naukri ${YEAR}: Government exam results, direct bharti, merit lists. SSC, Railway, Banking, State-level Anganwadi, Panchayat, Court, Hospital jobs with apply links.`,
  keywords: buildPageKeywords({ pageType: "pillar", pillar: "government-exam" }),
  canonicalUrl: `${siteConfig.url}/sarkari-naukri`,
});

export default async function SarkariNaukriPage() {
  const [items, regions, categories, todayISO] = await Promise.all([
    getAllSarkariNaukri(),
    // This page covers government EXAMS and vacancies, so its Browse by State
    // list uses regions-with-records (exams by region OR vacancies by state) —
    // so exam-only states like Delhi, Chandigarh and J&K appear here too.
    getRegionsWithRecords(),
    getCategoryList(),
    getTodayIST(),
  ]);

  const examCount = items.filter((i) => i.recruitmentType === "exam").length;
  const directCount = items.filter((i) => i.recruitmentType === "direct").length;
  const sorted = sortByUrgency(items);

  // Quick Links hub entries follow the one rule (lib/hubs/contentHubs): empty
  // hubs are withheld here and reappear automatically once populated.
  const quickHubLinks = await filterHubLinks([
    { label: "Admit Card", href: "/admit-card" },
    { label: "Results", href: "/results" },
    { label: "Answer Key", href: "/answer-key" },
  ]);

  return (
    <div className="container mx-auto px-4 py-4">
      <Breadcrumb items={[{ name: SARKARI_LABELS.root, href: "/sarkari-naukri" }]} />

      {/* Ad hidden until a real creative is served */}
      <AdSlot position="category-top" size="728x90" hideWhenEmpty />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6">
        <div>
          <h1 className="font-heading font-bold text-2xl text-gray-900 mb-1">
            Sarkari Naukri {YEAR} — Government Jobs & Bharti
          </h1>
          {/* D2 trust rule: the date is the newest listing's own publishedAt, never the build date; no trustworthy date -> show only the count. */}
          {(() => {
            const lu = latestContentDate(items.map((i) => i.publishedAt));
            return (
              <p className="text-sm text-gray-500 mb-4">
                {items.length} published listings
                {lu ? <>· Last updated {new Date(lu).toLocaleDateString("en-IN")}</> : null}
              </p>
            );
          })()}

          {/* Type filters — overflow-x scrollable on mobile so the three pills never clip */}
          <div className="flex gap-2 mb-5 overflow-x-auto pb-1 scrollbar-none">
            <Link prefetch={false}
              href="/sarkari-naukri"
              className="rounded-full px-3 py-1.5 text-sm font-medium bg-primary text-white whitespace-nowrap shrink-0"
            >
              All ({items.length})
            </Link>
            <Link prefetch={false}
              href="/sarkari-naukri/exam"
              className="rounded-full px-3 py-1.5 text-sm font-medium border border-blue-200 text-blue-700 hover:bg-blue-50 whitespace-nowrap shrink-0"
            >
              {SARKARI_LABELS.exams} ({examCount})
            </Link>
            <Link prefetch={false}
              href="/sarkari-naukri/bharti"
              className="rounded-full px-3 py-1.5 text-sm font-medium border border-green-200 text-green-700 hover:bg-green-50 whitespace-nowrap shrink-0"
            >
              {SARKARI_LABELS.vacancies} ({directCount})
            </Link>
          </div>

          {/* Browse by category */}
          <section className="mb-6">
            <h2 className="font-heading font-semibold text-base text-gray-800 mb-3">Browse by Category</h2>
            <div className="flex flex-wrap gap-2">
              {categories.slice(0, 12).map((cat) => (
                <Link prefetch={false}
                  key={cat.category}
                  href={`/sarkari-naukri/${cat.category}`}
                  className="rounded-full border border-border px-3 py-1 text-xs text-gray-700 hover:border-primary hover:text-primary transition-colors"
                >
                  {sarkariCategoryLabel(cat.category)} ({cat.count})
                </Link>
              ))}
            </div>
          </section>

          {/* Listings — only the first page crosses the client boundary. The existing
              crawlable page chain carries the remaining records in the same site section. */}
          <SarkariNaukriList
            items={sorted.slice(0, VACANCY_PAGE_SIZE)}
            todayISO={todayISO}
            totalCount={sorted.length}
            allListingsHref={sorted.length > VACANCY_PAGE_SIZE ? jobPageHref(1) : undefined}
          />

          {/* K5 (batch 4): the crawlable entry into the page-by-page list. The full-list
              link above is a reader convenience; a crawl that follows links never clicks,
              and the records below the 20-row fold were orphan pages because of it. Test
              rows are excluded from the count here for the same reason the pagination spine
              excludes them — otherwise one reference row could make the trail link to a page
              that 404s. */}
          <VacancyListTrail
            total={sorted.filter((i) => !isTestSlug(i.slug)).length}
            pages={vacancyPageCount(sorted.filter((i) => !isTestSlug(i.slug)).length)}
          />
        </div>

        <aside className="flex flex-col gap-4">
          {/* Sidebar ad — hidden until a real creative is served */}
          <AdSlot position="category-sidebar" size="300x250" hideWhenEmpty />

          {/* Browse by state */}
          <div className="bg-card border border-border rounded p-4">
            <h2 className="font-heading font-semibold text-sm text-gray-800 mb-3 uppercase tracking-wide">
              Browse by State
            </h2>
            <ul className="space-y-1.5 text-sm">
              {regions.slice(0, 10).map((r) => (
                <li key={r.slug}>
                  <Link prefetch={false}
                    href={`/sarkari-naukri/state/${r.slug}`}
                    className="flex justify-between text-gray-700 hover:text-primary hover:underline"
                  >
                    <span>{r.label}</span>
                    <span className="text-gray-400 text-xs">{r.examCount + r.vacancyCount}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link prefetch={false} href="/sarkari-naukri/state" className="mt-3 inline-block text-xs font-semibold text-primary hover:underline">
              All states →
            </Link>
          </div>

          <div className="bg-card border border-border rounded p-4">
            <h2 className="font-heading font-semibold text-sm text-gray-800 mb-3 uppercase tracking-wide">Quick Links</h2>
            <ul className="space-y-1.5 text-sm">
              <li><Link prefetch={false} href="/sarkari-naukri/exam" className="text-gray-700 hover:text-primary hover:underline">{SARKARI_LABELS.exams}</Link></li>
              <li><Link prefetch={false} href="/sarkari-naukri/bharti" className="text-gray-700 hover:text-primary hover:underline">{SARKARI_LABELS.vacancies}</Link></li>
              {quickHubLinks.map((q) => (
                <li key={q.href}><Link prefetch={false} href={q.href} className="text-gray-700 hover:text-primary hover:underline">{q.label}</Link></li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
