/**
 * Catch-all route for /sarkari-naukri/[...segments]
 *
 * Handles three URL patterns:
 * 1. /sarkari-naukri/{slug}                   → sarkari_naukri table detail (direct bharti/exam jobs)
 * 2. /sarkari-naukri/{category}/{slug}        → exams table entity detail page (CMS Exam Manager)
 * 3. /sarkari-naukri/{category}/{slug}/{ct}   → exams content type page (admit-card, result, etc.)
 *
 * Static sub-routes (exam, bharti, state, department) have their own folders
 * and take precedence over this catch-all.
 */
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import Link from "next/link";
import { getSarkariNaukriBySlug, generateStaticSarkariNaukriParams, getByCategory as getSarkariByCategory, getAllSarkariNaukri } from "@/services/sarkariNaukriService";
import type { SarkariNaukriItem } from "@/services/sarkariNaukriService";
import { selectRelatedVacancies, type RelatedVacancyRow } from "@/lib/sarkari/relatedVacancies";
import { SARKARI_LABELS } from "@/lib/sarkari/labels";
import { getTodayIST } from "@/services/examService";
import { getExamBySlug, getExamsByCategory, getExamEditionsForSwitcher } from "@/services/examService";
import { sarkariCategoryLabel } from "@/lib/sarkari/categories";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { isEditionYear, buildEditionContext } from "@/lib/exam/editions";
import { categoryBreadcrumbLabel, categoryMismatch } from "@/lib/exam/categoryCanonical";
import { buildEditionMetadata, renderEditionPage } from "@/lib/exam/editionDispatch";
import { getContentPostsByExam, getLatestByContentType } from "@/services/contentPostService";
import { ctCanonicalUrl } from "@/lib/seo/canonicalOwnership";
import { examUpdatedFrom } from "@/lib/exam/lastUpdated";
import { EntityDetailPage } from "@/components/exam/EntityDetailPage";
import { ExamListRow } from "@/components/exam/ExamListRow";
import { SarkariNaukriList } from "@/components/sarkari-naukri/SarkariNaukriList";
import { sortRecruitmentsOpenFirst } from "@/lib/sarkari/listing";
import { buildExamMetadata } from "@/lib/seo/metadata";
import { examUpdateSeo } from "@/lib/seo/examUpdateMeta";
import { buildPageKeywords, buildSEOTitle, buildMetaDescription, buildLastModifiedSignal, getCurrentYear } from "@/lib/seo/keywords";
import { siteConfig } from "@/config/site";
import type { ContentType } from "@/types/exam";

// Sub-page components
import { SarkariNaukriDetailView } from "./SarkariNaukriDetailView";
import { SarkariNaukriContentTypeView } from "./SarkariNaukriContentTypeView";

export const revalidate = 600;
export const dynamicParams = true;

/** Pillars that are served by this route (covers both old and new DB values) */
const SERVED_PILLARS = new Set(["sarkari-naukri", "government-exam", "govt-vacancy"]);

/**
 * The "More vacancies" read for a vacancy detail page (owner batch 12, O1).
 *
 * Deliberately NOT the K4 contract. K4 says a failed list read must not become an empty list,
 * because on a hub page an empty list is a false content claim. Here the list is navigation: the
 * record's own page has already rendered from its own successful read, so the honest degradation
 * is to OMIT the block (MoreVacancies renders nothing) and say so in the log — never to render
 * "no other vacancies". A sibling read failing must not turn a working detail page into a 500.
 *
 * getAllSarkariNaukri is the same cached, published-only read the hub and /jobs/page/N already
 * use (unstable_cache, tag "sarkari-naukri", 1800s), so this adds no query shape and no load.
 */
async function readMoreVacancies(item: SarkariNaukriItem): Promise<RelatedVacancyRow[]> {
  try {
    return selectRelatedVacancies(item, await getAllSarkariNaukri());
  } catch (err) {
    console.error(`[sarkari-naukri] More vacancies omitted for ${item.slug}: sibling read failed:`, err);
    return [];
  }
}

type Props = { params: Promise<{ segments: string[] }> };

export async function generateStaticParams() {
  const items = await generateStaticSarkariNaukriParams();
  return items.map((item) => ({ segments: [item.slug] }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { segments } = await params;

  if (segments.length === 1) {
    // Single slug — sarkari_naukri item or exams fallback.
    // (Legacy hub slugs central/state-government-jobs never reach here —
    // they 308 via next.config before routing.)
    const slug = segments[0];
    const item = await getSarkariNaukriBySlug(slug);
    if (item) {
      return buildExamMetadata({
        pageType: "exam-entity",
        title: item.seoTitle ?? item.title,   // K2: the template adds the brand suffix
        description: item.seoDescription ?? `${item.title}. ${item.organization}. Check status, dates, eligibility and apply online.`,
        canonicalUrl: `${siteConfig.url}/sarkari-naukri/${slug}`,
      });
    }
    // Try exams table
    const exam = await getExamBySlug(slug);
    if (exam && SERVED_PILLARS.has(exam.pillar)) {
      // Title year = the CURRENT edition's year (current_edition_id), not the calendar year,
      // so the main page's title matches the cycle it renders. Falls back to calendar year
      // only when no current edition is loaded.
      const year = exam.currentEditionYear ?? getCurrentYear();
      // 4a (2g): a fresher title from the latest PUBLISHED update, else evergreen.
      const seo = examUpdateSeo(exam, await getContentPostsByExam(exam.id, undefined, exam.slug));
      return buildExamMetadata({
        pageType: "exam-entity",
        title: exam.seoTitle ?? seo?.title ?? `${exam.name} ${year} — Notification, Eligibility & Apply`,
        description: exam.seoDescription ?? seo?.description ?? buildMetaDescription(exam.name, "notification", "", year),
        keywords: buildPageKeywords({ pageType: "exam-entity", pillar: "government-exam", examSlug: slug }),
        canonicalUrl: `${siteConfig.url}/sarkari-naukri/${exam.category}/${slug}`,
        tags: exam.tags,
        updatedAt: examUpdatedFrom(exam) ?? undefined,
      });
    }

    // Category listing metadata (canonical + title) when the slug is a category with records.
    const [catExams, catJobs] = await Promise.all([getExamsByCategory(slug), getSarkariByCategory(slug)]);
    if (catExams.length > 0 || catJobs.length > 0) {
      const label = sarkariCategoryLabel(slug);
      const total = catExams.length + catJobs.length;
      return buildExamMetadata({
        pageType: "exam-entity",
        title: `${label} — Latest Government Jobs & Notifications`,
        description: `Browse ${total} latest ${label.toLowerCase()} — notifications, eligibility, important dates and apply-online links on IndianExamInfo.`,
        canonicalUrl: `${siteConfig.url}/sarkari-naukri/${slug}`,
      });
    }
    return {};
  }

  if (segments.length === 2) {
    // category/slug — exams table entity. Canonical from the RECORD (the page 308s a wrong
    // segment to this exact URL), never echoed from the URL.
    const [, slug] = segments;
    const exam = await getExamBySlug(slug);
    if (!exam || !SERVED_PILLARS.has(exam.pillar) || !exam.category) return {};
    // Title year = current edition's year (current_edition_id), not calendar year.
    const year = exam.currentEditionYear ?? getCurrentYear();
    // 4a (2g): a fresher title from the latest PUBLISHED update, else evergreen.
    const seo = examUpdateSeo(exam, await getContentPostsByExam(exam.id, undefined, exam.slug));
    return buildExamMetadata({
      pageType: "exam-entity",
      title: exam.seoTitle ?? seo?.title ?? `${exam.name} ${year} — Notification, Eligibility & Apply`,
      description: exam.seoDescription ?? seo?.description ?? buildMetaDescription(exam.name, "notification", "", year),
      keywords: buildPageKeywords({ pageType: "exam-entity", pillar: "government-exam", examSlug: slug }),
      canonicalUrl: `${siteConfig.url}/sarkari-naukri/${exam.category}/${slug}`,
      tags: exam.tags,
      updatedAt: examUpdatedFrom(exam) ?? undefined,
    });
  }

  if (segments.length === 3) {
    const [, slug, seg3] = segments;

    // Year → a specific edition page. Shared dispatch owns the SEO rules (canonical → MAIN,
    // noindex non-current, 404-safe). Canonical base from the RECORD (see the guard in the
    // page handler — a wrong segment 308s before this metadata matters on the final URL).
    if (isEditionYear(seg3)) {
      const rec = await getExamBySlug(slug);
      if (!rec || !SERVED_PILLARS.has(rec.pillar) || !rec.category) return {};
      return buildEditionMetadata({
        slug,
        year: Number(seg3),
        absoluteBasePath: `${siteConfig.url}/sarkari-naukri/${rec.category}/${slug}`,
        servedPillars: SERVED_PILLARS,
      });
    }

    // Otherwise → content type page
    const contentType = seg3;
    const exam = await getExamBySlug(slug);
    if (!exam || !SERVED_PILLARS.has(exam.pillar) || !exam.category) return {};
    const year = getCurrentYear();
    // Canonical ownership (P1 item 14): self-canonical only when this page shows what the
    // main exam page does not; otherwise the main page is named.
    const mainUrl = `${siteConfig.url}/sarkari-naukri/${exam.category}/${slug}`;
    const ctPosts = await getContentPostsByExam(exam.id, contentType as ContentType, exam.slug);
    const { canonical } = ctCanonicalUrl(
      { contentType, update: ctPosts[0] ?? null },
      { self: `${mainUrl}/${contentType}`, main: mainUrl },
    );
    return buildExamMetadata({
      pageType: "content-type",
      title: buildSEOTitle(exam.shortName, contentType, year),
      description: buildMetaDescription(exam.name, contentType as ContentType, "", year),
      keywords: buildPageKeywords({ pageType: "content-type", pillar: "government-exam", examSlug: slug, contentType: contentType as ContentType }),
      canonicalUrl: canonical,
      updatedAt: examUpdatedFrom(exam) ?? undefined,
    });
  }

  return {};
}

export default async function SarkariNaukriCatchAll({ params }: Props) {
  const { segments } = await params;

  // ─── Pattern 1: Single slug ─────────────────────────────────────────
  // (Legacy hub slugs central/state-government-jobs 308 via next.config
  // before routing — they never reach this handler.)
  if (segments.length === 1) {
    const slug = segments[0];

    // Try sarkari_naukri table first (direct bharti/exam jobs)
    const item = await getSarkariNaukriBySlug(slug);
    if (item) {
      // O1 (owner batch 12): the onward links are selected in the route so the view stays a
      // pure function of its props.
      const [todayISO, related] = await Promise.all([getTodayIST(), readMoreVacancies(item)]);
      return <SarkariNaukriDetailView item={item} slug={slug} todayISO={todayISO} related={related} />;
    }

    // Fallback: try exams table — if found with category, redirect to canonical URL
    const exam = await getExamBySlug(slug);
    if (exam && SERVED_PILLARS.has(exam.pillar)) {
      if (exam.category) {
        permanentRedirect(`/sarkari-naukri/${exam.category}/${exam.slug}`);
      }
      // No category — render EntityDetailPage directly (with switcher, same rule as every route)
      const basePath = `/sarkari-naukri/${exam.slug}`;
      const editions = await getExamEditionsForSwitcher(exam.slug);
      const currentEd = editions.find((e) => e.isCurrent);
      const editionContext = currentEd ? buildEditionContext(editions, currentEd.year, basePath) : null;
      return (
        <EntityDetailPage
          exam={exam}
          editionContext={editionContext ?? undefined}
          breadcrumbs={[
            { name: SARKARI_LABELS.root, href: "/sarkari-naukri" },
            { name: exam.shortName, href: basePath },
          ]}
        />
      );
    }

    // Fallback: try as a CATEGORY listing. Govt-vacancy content lives in two tables —
    // exams (CMS Exam Manager) and sarkari_naukri (direct jobs) — so a category can be
    // backed by either. Query both; render if either has published records.
    const [categoryExams, categoryJobs, todayISO] = await Promise.all([
      getExamsByCategory(slug),
      getSarkariByCategory(slug),
      getTodayIST(),
    ]);

    // Real 404 when the category matches NEITHER table — no soft-empty 200 shell.
    if (categoryExams.length === 0 && categoryJobs.length === 0) {
      notFound();
    }

    const categoryLabel = sarkariCategoryLabel(slug);
    return (
      <div className="container mx-auto px-4 py-4">
        <Breadcrumb items={[{ name: SARKARI_LABELS.root, href: "/sarkari-naukri" }, { name: categoryLabel, href: `/sarkari-naukri/${slug}` }]} />
        <h1 className="font-heading font-bold text-2xl text-gray-900 mb-4 mt-3">{categoryLabel}</h1>
        {categoryExams.length > 0 && (
          <section aria-label="Government exams" className="mb-5">
            <h2 className="font-heading font-semibold text-base text-gray-800 mb-3">{SARKARI_LABELS.exams}</h2>
            <div className="divide-y divide-border border-t border-border">
              {categoryExams.map((e) => <ExamListRow key={e.id} exam={e} />)}
            </div>
          </section>
        )}
        {categoryJobs.length > 0 && (
          <section aria-label="Government vacancies">
            <h2 className="font-heading font-semibold text-base text-gray-800 mb-3">{SARKARI_LABELS.vacancies}</h2>
            <SarkariNaukriList items={sortRecruitmentsOpenFirst(categoryJobs)} todayISO={todayISO} />
          </section>
        )}
      </div>
    );
  }

  // ─── Pattern 2: category/slug — Exam entity detail ──────────────────
  if (segments.length === 2) {
    const [category, slug] = segments;
    // Lookup by SLUG ONLY: a WRONG category segment must get one 308 hop to the record's
    // canonical (category-canonical rule), not a 404. A served record with NO category
    // keeps the old fall-through (it has no public URL under /sarkari-naukri/{cat}/…).
    const exam = await getExamBySlug(slug);

    if (!exam || !SERVED_PILLARS.has(exam.pillar) || !exam.category) {
      // Maybe slug is a subcategory — show listing
      const subCategoryExams = await getExamsByCategory(slug);
      if (subCategoryExams.length > 0) {
        const categoryLabel = category.replace(/-/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase());
        const subLabel = slug.replace(/-/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase());
        return (
          <div className="container mx-auto px-4 py-4">
            <h1 className="font-heading font-bold text-2xl text-gray-900 mb-4">{subLabel}</h1>
            <p className="text-sm text-gray-500 mb-4">Under {categoryLabel}</p>
            <div className="divide-y divide-border border-t border-border">
              {subCategoryExams.map((e) => <ExamListRow key={e.id} exam={e} />)}
            </div>
          </div>
        );
      }
      notFound();
    }

    if (categoryMismatch(category, exam)) permanentRedirect(`/sarkari-naukri/${exam.category}/${slug}`);

    // Label and hrefs from the RECORD (categories.name, verbatim) — never the URL segment.
    const categoryLabel = categoryBreadcrumbLabel(exam, category);
    const basePath = `/sarkari-naukri/${exam.category}/${slug}`;

    // Switcher on the MAIN page when ≥1 other edition with content exists. viewingYear = the
    // CURRENT edition's year (resolved from is_current, NOT from year order).
    const editions = await getExamEditionsForSwitcher(slug);
    const currentEd = editions.find((e) => e.isCurrent);
    const editionContext = currentEd
      ? buildEditionContext(editions, currentEd.year, basePath)
      : null;

    return (
      <EntityDetailPage
        exam={exam}
        breadcrumbs={[
          { name: SARKARI_LABELS.root, href: "/sarkari-naukri" },
          { name: categoryLabel, href: `/sarkari-naukri/${exam.category}` },
          { name: exam.shortName, href: basePath },
        ]}
        editionContext={editionContext ?? undefined}
      />
    );
  }

  // ─── Pattern 3: category/slug/{contentType | year} ──────────────────
  if (segments.length === 3) {
    const [category, slug, seg3] = segments;

    // Category-canonical (one 308 hop) — covers BOTH the year and content-type forms;
    // suffix preserved. A served record with no category has no public URL here.
    {
      const rec = await getExamBySlug(slug);
      if (rec && SERVED_PILLARS.has(rec.pillar)) {
        if (!rec.category) notFound();
        if (categoryMismatch(category, rec)) permanentRedirect(`/sarkari-naukri/${rec.category}/${slug}/${seg3}`);
      }
    }

    // 3a. Year segment → a specific edition (see CORE INVARIANT: year is a label, not lifecycle).
    // Shared dispatch owns resolve → current-year redirect → thin-404 → render + switcher.
    if (isEditionYear(seg3)) {
      const year = Number(seg3);
      const basePath = `/sarkari-naukri/${category}/${slug}`;
      return renderEditionPage({
        slug,
        year,
        basePath,
        absoluteBasePath: `${siteConfig.url}${basePath}`,
        servedPillars: SERVED_PILLARS,
        breadcrumbs: (exam, y) => [
          { name: SARKARI_LABELS.root, href: "/sarkari-naukri" },
          { name: categoryBreadcrumbLabel(exam, category), href: `/sarkari-naukri/${exam.category ?? category}` },
          { name: exam.shortName, href: basePath },
          { name: String(y), href: `${basePath}/${y}` },
        ],
      });
    }

    // 3b. Otherwise → content-type page (existing behaviour).
    const contentType = seg3;
    const exam = await getExamBySlug(slug);
    if (!exam || !SERVED_PILLARS.has(exam.pillar) || !exam.category) notFound();
    return (
      <SarkariNaukriContentTypeView
        exam={exam}
        category={exam.category}
        slug={slug}
        contentType={contentType}
      />
    );
  }

  notFound();
}
