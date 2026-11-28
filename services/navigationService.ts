/**
 * navigationService.ts — Data service for the mega navigation.
 *
 * Server-side: getNavigationCategories (ISR cached 60min)
 * Client-side: getExamsForCategory, searchExamsInPillar (on-demand)
 */
import { createServerClient } from "@/lib/supabase/server";
import { cached } from "@/lib/cache";
import { fetchDerivedStatuses, getUniversityNavRecords } from "@/services/examService";
import { TEST_SLUG_LIKE } from "@/lib/testContent";
import type { Pillar } from "@/types/exam";
import type { NavigationTree } from "@/types/navigation";
import { getCategoryList } from "@/services/sarkariNaukriService";
import { buildNavigationTrees } from "@/lib/navigation/static-data";
import { SITE_LINKS } from "@/lib/navigation/siteLinks";

// --- Types -------------------------------------------------------------------

export interface NavigationCategory {
  id: string;
  slug: string;
  name: string;
  pillar: Pillar;
  icon: string | null;
  displayOrder: number;
  isVisible: boolean;
  badge: "popular" | "new" | "updated" | null;
  customLabel: string | null;
  customIcon: string | null;
  featuredExamIds: string[];
  maxItems: number;
  showExamCount: boolean;
  examCount: number;
}

export interface NavigationExam {
  id: string;
  slug: string;
  shortName: string;
  name: string;
  isFeatured: boolean;
  status: string;
  categorySlug: string;
  pillar: Pillar;
}

// --- Server-side: Categories (ISR cached) ------------------------------------

export async function getNavigationCategories(pillar: Pillar): Promise<NavigationCategory[]> {
  return cached(async () => {
    try {
      const supabase = createServerClient();

      const { data, error } = await supabase
        .from("categories")
        .select(`
          id, slug, name, pillar, icon, order_index,
          navigation_config!inner(
            display_order, is_visible, badge, custom_label, custom_icon,
            featured_exam_ids, max_items, show_exam_count
          )
        `)
        .eq("pillar", pillar)
        .eq("is_active", true)
        .is("parent_id", null)
        .order("order_index");

      if (error) {
        // The join failure used to be invisible — log it, then degrade to the
        // plain query (shared nav must not hard-fail every page, but ops must
        // see the degradation).
        console.error(`[navigationService] getNavigationCategories(${pillar}) join failed, using fallback:`, error);
        // Fallback: query without navigation_config join
        const { data: fallback, error: fallbackErr } = await supabase
          .from("categories")
          .select("id, slug, name, pillar, icon, order_index")
          .eq("pillar", pillar)
          .eq("is_active", true)
          .is("parent_id", null)
          .order("order_index");
        if (fallbackErr) {
          console.error(`[navigationService] getNavigationCategories(${pillar}) fallback ALSO failed:`, fallbackErr);
          return [];
        }

        return (fallback ?? []).map((c: any, i: number) => ({
          id: c.id,
          slug: c.slug,
          name: c.name,
          pillar: c.pillar,
          icon: c.icon,
          displayOrder: c.order_index ?? i,
          isVisible: true,
          badge: null,
          customLabel: null,
          customIcon: null,
          featuredExamIds: [],
          maxItems: 15,
          showExamCount: true,
          examCount: 0,
        }));
      }

      // Get exam counts per category. A failed count read used to be invisible
      // (every badge silently showed 0). Nav degrades — but with a log.
      const categoryIds = (data ?? []).map((c: any) => c.id);
      const { data: counts, error: countsErr } = await supabase
        .from("exams")
        .select("category_id")
        .in("category_id", categoryIds)
        .eq("is_published", true)
        .not("slug", "like", TEST_SLUG_LIKE);
      if (countsErr) {
        console.error(`[navigationService] getNavigationCategories(${pillar}) exam-count read failed (badges show 0):`, countsErr);
      }

      const countMap: Record<string, number> = {};
      for (const row of (counts ?? []) as any[]) {
        countMap[row.category_id] = (countMap[row.category_id] ?? 0) + 1;
      }

      return (data ?? [])
        .map((c: any) => {
          const nc = c.navigation_config;
          return {
            id: c.id,
            slug: c.slug,
            name: nc?.custom_label || c.name,
            pillar: c.pillar,
            icon: nc?.custom_icon || c.icon,
            displayOrder: nc?.display_order ?? c.order_index ?? 0,
            isVisible: nc?.is_visible ?? true,
            badge: nc?.badge ?? null,
            customLabel: nc?.custom_label ?? null,
            customIcon: nc?.custom_icon ?? null,
            featuredExamIds: nc?.featured_exam_ids ?? [],
            maxItems: nc?.max_items ?? 15,
            showExamCount: nc?.show_exam_count ?? true,
            examCount: countMap[c.id] ?? 0,
          };
        })
        .filter((c) => c.isVisible)
        .sort((a, b) => a.displayOrder - b.displayOrder);
    } catch (err) {
      console.error(`[navigationService] getNavigationCategories(${pillar}) failed:`, err);
      return [];
    }
  }, ["navigation", `nav:${pillar}`], { revalidate: 3600 });
}

// --- Client-side: Exams for a category (called on hover/tap) ------------------

export async function getExamsForCategory(
  categoryId: string,
  limit = 15,
  featuredIds: string[] = []
): Promise<NavigationExam[]> {
  try {
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from("exams")
      .select("id, slug, short_name, name, is_featured, category_id, pillar, categories!category_id(slug)")
      .eq("category_id", categoryId)
      .eq("is_published", true)
      .not("slug", "like", TEST_SLUG_LIKE)
      .order("is_featured", { ascending: false })
      .order("name")
      .limit(limit);

    if (error) throw error;

    const exams = (data ?? []).map((e: any) => ({
      id: e.id,
      slug: e.slug,
      shortName: e.short_name ?? "",
      name: e.name,
      isFeatured: e.is_featured ?? false,
      // status is not a column on exams any more (step 4 dropped it); selecting it
      // threw 42703 and the whole query fell through to []. Read it from the
      // exam_derived_status VIEW — the same single source examService uses.
      status: "upcoming",
      categorySlug: e.categories?.slug ?? "",
      pillar: e.pillar,
    }));
    const derived = await fetchDerivedStatuses(supabase, exams.map((x) => x.id));
    for (const x of exams) {
      const d = derived.get(x.id);
      if (d?.status) x.status = d.status;
    }

    // Pin featured exams (from navigation_config) to the top
    if (featuredIds.length > 0) {
      const featured = exams.filter((e) => featuredIds.includes(e.id));
      const rest = exams.filter((e) => !featuredIds.includes(e.id));
      return [...featured, ...rest];
    }

    return exams;
  } catch (err) {
    console.error("[navigationService] getExamsForCategory failed:", err);
    return [];
  }
}

// --- Client-side: Search exams within a pillar -------------------------------

export async function searchExamsInPillar(
  pillar: Pillar,
  query: string,
  limit = 20
): Promise<NavigationExam[]> {
  if (!query || query.length < 2) return [];

  try {
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from("exams")
      .select("id, slug, short_name, name, is_featured, pillar, categories!category_id(slug)")
      .eq("pillar", pillar)
      .eq("is_published", true)
      .not("slug", "like", TEST_SLUG_LIKE)
      .or(`name.ilike.%${query}%,short_name.ilike.%${query}%`)
      .order("is_featured", { ascending: false })
      .order("name")
      .limit(limit);

    if (error) throw error;

    const exams = (data ?? []).map((e: any) => ({
      id: e.id,
      slug: e.slug,
      shortName: e.short_name ?? "",
      name: e.name,
      isFeatured: e.is_featured ?? false,
      // status read from the exam_derived_status VIEW (exams.status is dropped).
      status: "upcoming",
      categorySlug: e.categories?.slug ?? "",
      pillar: e.pillar,
    }));
    const derived = await fetchDerivedStatuses(supabase, exams.map((x) => x.id));
    for (const x of exams) {
      const d = derived.get(x.id);
      if (d?.status) x.status = d.status;
    }
    return exams;
  } catch (err) {
    console.error("[navigationService] searchExamsInPillar failed:", err);
    return [];
  }
}

// --- Get all pillar categories (for header server rendering) -----------------

export interface PrebuiltCardData {
  id: string;
  slug: string;
  name: string;
  icon: string | null;
  examCount: number;
  topExams: { slug: string; shortName: string }[];
  badge: "popular" | "new" | "updated" | null;
  pillar: string;
}

/**
 * Pre-builds complete navigation card data server-side.
 * Fetches categories + top 3 exams per category in one cached call.
 * This eliminates client-side fetching — menu opens instantly.
 */
export async function getPrebuiltNavigationCards(pillar: Pillar): Promise<PrebuiltCardData[]> {
  return cached(async () => {
    try {
      const categories = await getNavigationCategories(pillar);
      const supabase = createServerClient();

      // Batch fetch: get top 3 exams for all categories in one query. A failed
      // read used to be invisible — cards rendered with zero top-exams forever
      // (1h cache). Surface it so the mega-menu degradation is at least logged.
      const categoryIds = categories.map((c) => c.id);
      const { data: allExams, error: examsErr } = await supabase
        .from("exams")
        .select("id, slug, short_name, name, is_featured, category_id")
        .in("category_id", categoryIds)
        .eq("is_published", true)
        .not("slug", "like", TEST_SLUG_LIKE)
        .order("is_featured", { ascending: false })
        .order("name");
      if (examsErr) throw examsErr;

      // Group exams by category
      const examsByCategory: Record<string, { slug: string; shortName: string }[]> = {};
      for (const exam of (allExams ?? []) as any[]) {
        const catId = exam.category_id;
        if (!examsByCategory[catId]) examsByCategory[catId] = [];
        if (examsByCategory[catId].length < 3) {
          examsByCategory[catId].push({ slug: exam.slug, shortName: exam.short_name || exam.name });
        }
      }

      return categories.map((cat) => ({
        id: cat.id,
        slug: cat.slug,
        name: cat.customLabel || cat.name,
        icon: cat.customIcon || cat.icon,
        examCount: cat.examCount,
        topExams: examsByCategory[cat.id] ?? [],
        badge: cat.badge,
        pillar,
      }));
    } catch (err) {
      console.error(`[navigationService] getPrebuiltNavigationCards(${pillar}) failed:`, err);
      return [];
    }
  }, ["navigation", `nav-cards:${pillar}`], { revalidate: 3600 });
}

export async function getAllNavigationData(): Promise<Record<string, NavigationCategory[]>> {
  const [entranceExam, sarkariNaukri, boardUniversity] = await Promise.all([
    getNavigationCategories("entrance-exam"),
    getNavigationCategories("government-exam"),
    getNavigationCategories("board-exam"),
  ]);

  return {
    "entrance-exam":  entranceExam,
    "government-exam": sarkariNaukri,
    "sarkari-naukri": sarkariNaukri,  // legacy alias
    "board-exam":     boardUniversity,
    "university-exam": [],
    "govt-vacancy":   [],
    "news":           [],
  };
}

// --- Full header trees are loaded only when navigation opens -----------------

export type NavigationPillarSummary = Pick<NavigationTree, "pillar" | "label" | "href">;

/** Small, DB-free payload safe to send in every page's initial HTML. */
export function getNavigationPillarSummaries(): NavigationPillarSummary[] {
  return [
    { pillar: "government-exam", ...SITE_LINKS.pillars.governmentJobs },
    { pillar: "entrance-exam", ...SITE_LINKS.pillars.admissions },
    { pillar: "board-exam", ...SITE_LINKS.pillars.boardExams },
    { pillar: "university-exam", ...SITE_LINKS.pillars.university },
    { pillar: "news", ...SITE_LINKS.pillars.news },
  ];
}

/** Full menu trees are fetched only when a reader opens navigation. */
export async function getNavigationTrees(): Promise<NavigationTree[]> {
  const [realCategories, universityRecords] = await Promise.all([
    getCategoryList(),
    getUniversityNavRecords(),
  ]);
  return buildNavigationTrees(realCategories, universityRecords);
}
