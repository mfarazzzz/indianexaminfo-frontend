/**
 * contentPostService.ts — Reads content posts from Supabase (live CMS-managed data).
 *
 * Previously read from hardcoded /data/contentPosts.ts.
 * Now queries the `content_posts` table.
 * Field mapping mirrors CMS src/services/contentService.ts mapRow() exactly.
 */

import { createServerClient } from "@/lib/supabase/server";
import { cached } from "@/lib/cache";
import type { ContentPost, ContentType, Pillar } from "@/types/exam";
import { orderUpdatesForReader, tickerPool, homeBulletinPool, TICKER_CAP } from "@/lib/exam/updateFeed";
import { excludeTest } from "@/lib/testContent";

/** B2 reader rule: an update whose expiry has passed is hidden EVERYWHERE.
 *  Computed per call - never a module-level constant. */
const expiryOr = () => "expires_at.is.null,expires_at.gt." + new Date().toISOString();

/** The exam join for ticker/home cells: the reader link is the EXAM page,
 *  built from the stored exam row's own slug/pillar/category - never invented. */
const EXAM_EMBED =
  "exam:exams!content_posts_exam_id_fkey(slug, pillar, is_verified, verified_at, cat:categories!exams_category_id_fkey(slug))";

// ── Row mapper ───────────────────────────────────────────────────────────
function mapRow(row: Record<string, unknown>): ContentPost {
  return {
    id: row.id as string,
    slug: row.slug as string,
    title: row.title as string,
    excerpt: (row.excerpt as string) ?? "",
    content: (row.content as string) ?? "",
    examEntityId: (row.exam_id as string) ?? "",
    examEntityName: (row.exam_entity_name as string) ?? "",
    pillar: row.pillar as Pillar,
    contentType: row.content_type as ContentType,
    quickLinks: (row.quick_links as ContentPost["quickLinks"]) ?? [],
    importantDates: (row.important_dates as ContentPost["importantDates"]) ?? [],
    contentTypeData: (row.content_type_data as Record<string, unknown>) ?? {},
    attachmentUrls: (row.attachment_urls as ContentPost["attachmentUrls"]) ?? [],
    publishedAt: (row.published_at as string) ?? (row.updated_at as string) ?? "",
    updatedAt: (row.updated_at as string) ?? "",
    status: row.status === "published" ? "published" : "draft",
    featuredImage: (row.featured_image as string) ?? "",
    tags: (row.tags as string[]) ?? [],
    isFeatured: (row.is_featured as boolean) ?? false,
    seoTitle: (row.seo_title as string) ?? "",
    seoDescription: (row.seo_description as string) ?? "",
    faqs: (row.faqs as ContentPost["faqs"]) ?? [],
    // D-P2 / 4b Updates lifecycle — only meaningful on an exam update; a plain
    // post leaves these null/undefined and the reader shows no chip for them.
    kind: (row.kind as ContentPost["kind"]) ?? null,
    supersedesId: (row.supersedes_id as string) ?? null,
    verifiedBy: (row.verified_by as string) ?? null,
    displayOrder: typeof row.display_order === "number" ? row.display_order : 0,
    expiresAt: (row.expires_at as string) ?? null,
    isPinned: (row.is_pinned as boolean) ?? false,
    // Joined exam identity - present only on the embed selects used by the
    // ticker/home pools (B3/B4); null elsewhere. Never invented.
    examSlug: ((row as any).exam?.slug as string) ?? null,
    examCategorySlug: ((row as any).exam?.cat?.slug as string) ?? null,
    examPillar: ((row as any).exam?.pillar as string) ?? null,
    section: (row.section as string) ?? null,
    sourceLink: (row.source_link as string) ?? null,
    bulletinKind: ((row.content_type_data as any)?.bulletin?.kind as ContentPost["bulletinKind"]) ?? null,
    bulletinDate: ((row.content_type_data as any)?.bulletin?.date as string) ?? null,
    relatedVacancySlug: ((row.content_type_data as any)?.bulletin?.link?.type === "vacancy"
      ? (row.content_type_data as any)?.bulletin?.link?.value as string : null) ?? null,
    linkedVerified: typeof (row as any).exam?.is_verified === "boolean" ? (row as any).exam.is_verified : null,
  };
}

// ── Service functions ────────────────────────────────────────────────────

export async function getContentPostsByExam(
  examId: string,
  contentType?: ContentType,
  examSlug?: string
): Promise<ContentPost[]> {
  return cached(async () => {
    try {
      const supabase = createServerClient();
      let query = supabase
        .from("content_posts")
        .select("*")
        .eq("exam_id", examId)
        .eq("status", "published")
        .or(expiryOr()); // B2: expired updates never render (withdrawn still shown - History)

      if (contentType) {
        query = query.eq("content_type", contentType);
      }

      const { data, error } = await query.order("updated_at", { ascending: false });
      if (error) throw error;
      // B2: pinned first (reader cap 3), then newest.
      return orderUpdatesForReader((data ?? []).map((r: any) => mapRow(r)));
    } catch (err) {
      console.error("[contentPostService] getContentPostsByExam failed:", err);
      throw err;   // K4: a failed read is not an empty answer (same rule as examService#getExamBySlug)
    }
  }, [
    "exams",
    "content-posts",
    `content-posts:exam:${examId}`,
    ...(contentType ? [`content-type:${contentType}`] : []),
    // `exam:{slug}` is the tag the CMS revalidates on an exam save AND on a
    // content-module save for that exam (revalidateAfterExamSave /
    // revalidateAfterModuleSave), so editing this exam's content clears exactly
    // this entry. `exams` is the broad fallback (also CMS-emitted on exam save).
    ...(examSlug ? [`exam:${examSlug}`] : []),
  ], { revalidate: 600 });
}

/**
 * Canonical ownership for content-type pages (P1 item 14). The route and the sitemap
 * must answer with ONE source of truth, or a page can be canonical-to-main in its own
 * <link> and submitted as its own URL in the same breath.
 *
 * `ctPagesWithOwnContent` answers it for every exam in one read: which (exam, content
 * type) pairs are built on a published, unexpired update that carries its own prose or
 * structured content-type data. Bounded by design — only exam-linked published posts,
 * 27 rows today — and the sitemap revalidates hourly. If that set ever grows large, the
 * fix is a count/flag RPC rather than dropping the rule.
 *
 * It returns a PLAIN object, not a Map: `cached()` wraps `unstable_cache`, which
 * serialises its result, and a Map comes back as an empty object — the `.get()` call
 * then throws at build time. Plain data across a cache boundary, always. (That is what
 * `ownContentByExam` and its test exist to guarantee.)
 */
export interface OwnContentRow {
  exam_id?: string | null;
  content_type?: string | null;
  content?: string | null;
  content_type_data?: unknown;
}

/**
 * The pure half of `ctPagesWithOwnContent`, split out so the cache-boundary contract is
 * testable: the value it returns must survive JSON serialisation (which is exactly what
 * `unstable_cache` does to it) and still be readable by the sitemap. A Map passes a
 * type check and fails at build — this is the guard against that.
 */
export function ownContentByExam(rows: readonly OwnContentRow[]): Record<string, string[]> {
  const byExam: Record<string, Set<string>> = {};
  for (const row of rows ?? []) {
    const examId = typeof row?.exam_id === "string" ? row.exam_id : "";
    const ct = typeof row?.content_type === "string" ? row.content_type : "";
    if (!examId || !ct) continue;
    const content = typeof row.content === "string" ? row.content : "";
    const dataCol = row.content_type_data;
    const hasData = !!dataCol && typeof dataCol === "object" && !Array.isArray(dataCol)
      && Object.keys(dataCol as object).length > 0;
    // A notice with neither a body nor structured data shows the reader nothing the
    // main page does not already show — it cannot make the page self-canonical.
    if (!content.trim() && !hasData) continue;
    (byExam[examId] ??= new Set<string>()).add(ct);
  }
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(byExam)) out[k] = [...v];
  return out;
}

export async function ctPagesWithOwnContent(): Promise<Record<string, string[]>> {
  return cached(async () => {
    try {
      const supabase = createServerClient();
      const { data, error } = await supabase
        .from("content_posts")
        .select("exam_id, content_type, content, content_type_data")
        .eq("status", "published")
        .not("exam_id", "is", null)
        .or(expiryOr());
      if (error) throw error;
      return ownContentByExam((data ?? []) as OwnContentRow[]);
    } catch (err) {
      // K4 (batch 4) — this one no longer fails open. It decides WHICH URLs the sitemap
      // submits, so a swallowed read silently WITHDREW live, published content-type pages while
      // looking like a normal sitemap. Throwing means /sitemap.xml does not regenerate on a
      // blip and Google keeps the last good copy — no false claim in either direction.
      // (examPostUpdatedAts below keeps its fail-open: omitting a lastmod is never a lie.)
      console.error("[contentPostService] ctPagesWithOwnContent failed:", err);
      throw err;   // K4: a failed read is not an empty answer (same rule as examService#getExamBySlug)
    }
  }, ["exams", "content-posts", "content-posts:own-content"], { revalidate: 3600 });
}

/**
 * Trustworthy freshness for the sitemap (owner reader-trust fix, 23 Oct). The newest
 * PUBLISHED, UNEXPIRED exam-linked update's `updated_at`, per exam — one of the three
 * sources lib/exam/lastUpdated#resolveLastUpdated weighs (a published update IS a real
 * change). Bounded like ctPagesWithOwnContent (only exam-linked published rows). Returns
 * a PLAIN object (never a Map) so it survives the cache boundary, mapping
 * exam_id → updated_at strings.
 */
export interface PostDateRow { exam_id?: string | null; updated_at?: string | null }

export function postDatesByExam(rows: readonly PostDateRow[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const r of rows ?? []) {
    const id = typeof r?.exam_id === "string" ? r.exam_id : "";
    const ts = typeof r?.updated_at === "string" ? r.updated_at : "";
    if (!id || !ts.trim()) continue;
    (out[id] ??= []).push(ts);
  }
  return out;
}

export async function examPostUpdatedAts(): Promise<Record<string, string[]>> {
  return cached(async () => {
    try {
      const supabase = createServerClient();
      const { data, error } = await supabase
        .from("content_posts")
        .select("exam_id, updated_at")
        .eq("status", "published")
        .not("exam_id", "is", null)
        .or(expiryOr());
      if (error) throw error;
      return postDatesByExam((data ?? []) as PostDateRow[]);
    } catch (err) {
      // Fail open to "no post date" — deliberately NOT the K4 rule. A missing lastmod is an
      // omission the trustworthy rule was already allowed to make (lm() omits the key when there
      // is no honest date), so it cannot lie; throwing here would withhold the WHOLE sitemap
      // regeneration over a freshness field.
      console.error("[contentPostService] examPostUpdatedAts failed:", err);
      return {};
    }
  }, ["exams", "content-posts", "content-posts:exam-updated-ats"], { revalidate: 3600 });
}

export async function getContentPostBySlug(slug: string): Promise<ContentPost | null> {
  try {
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from("content_posts")
      .select("*")
      .eq("slug", slug)
      .eq("status", "published")
      .or(expiryOr())
      .is("exam_id", null) // a generic /news page never renders an exam-linked update
      .maybeSingle();
    if (error) {
      console.error(`[contentPostService] getContentPostBySlug: read FAILED — not a missing record:`, error);
      throw error;   // K4: a failed read must not become a 404 for a record that exists
    }
    if (!data) return null;   // clean miss — the row really is not there
    return mapRow(data as Record<string, unknown>);
  } catch (err) {
    console.error("[contentPostService] getContentPostBySlug failed:", err);
    throw err;   // K4: a failed read is not an empty answer (same rule as examService#getExamBySlug)
  }
}

export async function getLatestByContentType(
  contentType: ContentType,
  limit = 10
): Promise<ContentPost[]> {
  return cached(async () => {
    try {
      const supabase = createServerClient();
      const { data, error } = await supabase
        .from("content_posts")
        .select("*")
        .eq("content_type", contentType)
        .eq("status", "published")
        .or(expiryOr())
        .is("exam_id", null) // hubs/lists show generic posts only; exam updates live on the exam page
        .order("updated_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return excludeTest((data ?? []).map((r: any) => mapRow(r)));
    } catch (err) {
      console.error("[contentPostService] getLatestByContentType failed:", err);
      throw err;   // K4: a failed read is not an empty answer (same rule as examService#getExamBySlug)
    }
  }, [`hub:${contentType}`, "content-posts"], { revalidate: 900 });
}

export async function getContentPostsByPillar(pillar: Pillar): Promise<ContentPost[]> {
  try {
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from("content_posts")
      .select("*")
      .eq("pillar", pillar)
      .eq("status", "published")
      .or(expiryOr())
      .is("exam_id", null)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return excludeTest((data ?? []).map((r: any) => mapRow(r)));
  } catch (err) {
    console.error("[contentPostService] getContentPostsByPillar failed:", err);
    throw err;   // K4: a failed read is not an empty answer (same rule as examService#getExamBySlug)
  }
}

export async function getFeaturedContentPosts(): Promise<ContentPost[]> {
  try {
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from("content_posts")
      .select("*")
      .eq("is_featured", true)
      .eq("status", "published")
      .or(expiryOr())
      .is("exam_id", null)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    return excludeTest((data ?? []).map((r: any) => mapRow(r)));
  } catch (err) {
    console.error("[contentPostService] getFeaturedContentPosts failed:", err);
    return [];
  }
}

export async function searchContentPosts(query: string): Promise<ContentPost[]> {
  if (!query.trim()) return [];
  try {
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from("content_posts")
      .select("*")
      .eq("status", "published")
      .or(expiryOr())
      .is("exam_id", null) // search surfaces generic posts, not an exam's update feed
      .or(`title.ilike.%${query}%,exam_entity_name.ilike.%${query}%`)
      .limit(20);
    if (error) throw error;
    return excludeTest((data ?? []).map((r: any) => mapRow(r)));
  } catch (err) {
    console.error("[contentPostService] searchContentPosts failed:", err);
    return [];
  }
}

export async function getLatestContentPosts(limit = 10): Promise<ContentPost[]> {
  return cached(async () => {
    try {
      const supabase = createServerClient();
      const { data, error } = await supabase
        .from("content_posts")
        .select("*")
        .eq("status", "published")
        .or(expiryOr())
        .is("exam_id", null) // latest/ticker/RSS show generic posts only
        .order("updated_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return excludeTest((data ?? []).map((r: any) => mapRow(r)));
    } catch (err) {
      console.error("[contentPostService] getLatestContentPosts failed:", err);
      return [];
    }
  }, ["exams", "content-posts"], { revalidate: 900 });
}

/**
 * B3 ticker pool: the latest PUBLISHED EXAM-LINKED updates (not withdrawn,
 * not expired, newest first, cap 8), each joined to its exam so the cell can
 * link to the exam page. Generic news is excluded - it has /news. Empty ->
 * the ticker renders NOTHING (never an empty bar).
 */
export async function getTickerUpdates(limit = TICKER_CAP): Promise<ContentPost[]> {
  return cached(async () => {
    try {
      const supabase = createServerClient();
      const { data, error } = await supabase
        .from("content_posts")
        .select("*, " + EXAM_EMBED)
        .eq("status", "published")
        .not("exam_id", "is", null) // exam-linked BY DESIGN (the opposite of the leak rule)
        .or(expiryOr())
        .order("updated_at", { ascending: false })
        .limit(limit * 2); // headroom: withdrawn-kind rows are dropped client-side
      if (error) throw error;
      return excludeTest(tickerPool((data ?? []).map((r: any) => mapRow(r)), new Date().toISOString(), limit));
    } catch (err) {
      console.error("[contentPostService] getTickerUpdates failed:", err);
      return [];
    }
  }, ["exams", "content-posts", "ticker"], { revalidate: 600 });
}

/** Public dated bulletins authored in the CMS. Empty is a real answer; a failed read throws. */
export async function getPublishedBulletins(limit = 50): Promise<ContentPost[]> {
  return cached(async () => {
    const supabase = createServerClient();
    const { data, error } = await supabase.from("content_posts")
      .select("*, " + EXAM_EMBED)
      .eq("status", "published")
      .eq("section", "bulletin")
      .or(expiryOr())
      .order("published_at", { ascending: false, nullsFirst: false })
      .limit(limit);
    if (error) throw error;
    const posts = excludeTest((data ?? []).map((r: any) => mapRow(r)));
    const vacancySlugs = [...new Set(posts.map((p) => p.relatedVacancySlug).filter((s): s is string => !!s))];
    if (vacancySlugs.length === 0) return posts;
    const { data: vacancies, error: vacancyError } = await supabase.from("sarkari_naukri")
      .select("slug, verified_at").in("slug", vacancySlugs);
    if (vacancyError) throw vacancyError;
    const verified = new Map((vacancies ?? []).map((v: any) => [String(v.slug), !!v.verified_at]));
    return posts.map((p) => p.relatedVacancySlug
      ? { ...p, linkedVerified: verified.get(p.relatedVacancySlug) ?? false }
      : p);
  }, ["exams", "content-posts", "bulletins"], { revalidate: 300 });
}

/**
 * B4 home pool: same eligibility as the ticker, but pinned first (reader cap
 * 3) and filled to 6 total. Empty -> the home section renders NOTHING.
 */
export async function getHomeBulletin(): Promise<ContentPost[]> {
  return cached(async () => {
    try {
      const supabase = createServerClient();
      const [updates, bulletins] = await Promise.all([
        supabase.from("content_posts")
          .select("*, " + EXAM_EMBED)
          .eq("status", "published")
          .not("exam_id", "is", null)
          .or(expiryOr())
          .order("updated_at", { ascending: false })
          .limit(24),
        getPublishedBulletins(24),
      ]);
      if (updates.error) throw updates.error;
      return excludeTest(homeBulletinPool([
        ...(updates.data ?? []).map((r: any) => mapRow(r)),
        ...bulletins,
      ], new Date().toISOString()));
    } catch (err) {
      console.error("[contentPostService] getHomeBulletin failed:", err);
      return [];
    }
  }, ["exams", "content-posts", "ticker"], { revalidate: 600 });
}
