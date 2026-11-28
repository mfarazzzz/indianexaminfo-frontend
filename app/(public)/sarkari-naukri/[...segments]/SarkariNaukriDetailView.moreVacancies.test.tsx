/**
 * SarkariNaukriDetailView.moreVacancies.test.tsx — O1's rendered contract (owner batch 12).
 *
 * Rendered with renderToStaticMarkup: this is the HTML a crawl that does not run JavaScript
 * reads. What it pins:
 *
 *  • six plain <a href> anchors to the flat canonical vacancy URLs, plus one entry into the
 *    crawlable page-by-page list;
 *  • no anchor back to the page it is on, no duplicate href, no onclick/role="button" standing
 *    in for a real link;
 *  • nothing at all when `related` is empty — no "no other vacancies" claim, which would be a
 *    statement about the corpus this block is in no position to make;
 *  • the block is an ADDITION: the record's own headings and text are untouched and it sits
 *    after them.
 *
 * The selection itself is lib/sarkari/relatedVacancies.test.ts; this file only proves the
 * selection reaches the page as crawlable markup.
 */
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  usePathname: () => "/sarkari-naukri/up-asha-worker-bharti-2026-varanasi",
  useParams: () => ({ segments: ["up-asha-worker-bharti-2026-varanasi"] }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/components/ads/AdSlot", () => ({ AdSlot: () => null }));
vi.mock("@/components/layout/Breadcrumb", () => ({ Breadcrumb: () => null }));

import { SarkariNaukriDetailView } from "./SarkariNaukriDetailView";
import type { SarkariNaukriItem } from "@/services/sarkariNaukriService";
import { selectRelatedVacancies, type RelatedVacancyRow } from "@/lib/sarkari/relatedVacancies";

const TODAY = "2026-11-06";
const SLUG = "up-asha-worker-bharti-2026-varanasi";

function vacancy(over: Partial<SarkariNaukriItem> = {}): SarkariNaukriItem {
  return {
    id: "v1", slug: SLUG, title: "UP Asha Worker Bharti 2026",
    organization: "Department of Women Development and Child Services", department: null,
    state: "uttar-pradesh", district: "varanasi", category: "asha",
    recruitmentType: "direct", status: "completed",
    notificationDate: null, applicationStartDate: null, applicationEndDate: null,
    officialNotificationUrl: null, applicationUrl: null,
    vacancyCount: null, eligibility: null, ageLimit: null, payScale: null,
    description: "Short description of the vacancy.", seoDescription: null,
    verifiedAt: null, isNew: false, isFeatured: false, isUrgent: false,
    examDate: null, admitCardDate: null, admitCardUrl: null, answerKeyDate: null, answerKeyUrl: null,
    examMode: null, resultDate: null, resultUrl: null, cutoffMarks: null, totalCandidates: null,
    passPercentage: null, interviewDate: null, documentVerificationDate: null, meritListDate: null,
    meritListUrl: null, joiningDetails: null, walkInDate: null, walkInVenue: null,
    tags: [], createdAt: "2026-07-05", updatedAt: "2026-09-28", ...over,
  } as unknown as SarkariNaukriItem;
}

const related = (slug: string, over: Partial<RelatedVacancyRow> = {}): RelatedVacancyRow => ({
  slug, title: `Title ${slug}`, organization: "Some Department",
  status: "upcoming", updatedAt: "2026-10-01T00:00:00Z", ...over,
});

const markup = (items: readonly RelatedVacancyRow[]) =>
  renderToStaticMarkup(
    <SarkariNaukriDetailView
      item={vacancy()}
      slug={SLUG}
      todayISO={TODAY}
      // The route's pipeline, reproduced: the corpus goes through the ONE selector and the view
      // renders its output. Hand-prefiltering here instead would test a list the route never
      // produces, and would let a regression in the selector pass unnoticed.
      related={selectRelatedVacancies(vacancy(), items)}
    />,
  );

/** The block's own HTML, from its section start to the section close. */
function block(html: string): string {
  const start = html.indexOf('data-testid="more-vacancies"');
  if (start < 0) return "";
  const end = html.indexOf("</section>", start);
  return html.slice(start, end < 0 ? undefined : end);
}

const hrefs = (html: string) => [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map((m) => m[1]);

const SIX: RelatedVacancyRow[] = Array.from({ length: 6 }, (_, i) => related(`job-${i}`));

describe("the block reaches the page as crawlable anchors", () => {
  it("renders six flat vacancy links and one entry into the page-by-page list", () => {
    const b = block(markup(SIX));
    expect(b).not.toBe("");
    expect(b).toContain("More vacancies");

    const all = hrefs(b);
    expect(all).toHaveLength(7);
    expect(all.slice(0, 6)).toEqual(SIX.map((r) => `/sarkari-naukri/${r.slug}`));
    expect(all[6]).toBe("/sarkari-naukri/jobs/page/1");
    // Titles are the anchor text a crawler and a reader both use.
    for (const r of SIX) expect(b).toContain(r.title);
  });

  it("uses real <a href> anchors — no onclick, no button standing in for a link", () => {
    const b = block(markup(SIX));
    expect(b).not.toMatch(/onclick/i);
    expect(b).not.toMatch(/role="button"/);
    expect(b).not.toMatch(/<button/i);
    expect(b).toMatch(/<a href="\/sarkari-naukri\/job-0"/);
  });

  it("never links to the page it is on, and never repeats an href", () => {
    const b = block(markup([related(SLUG, { title: "Itself" }), ...SIX]));
    // The selector drops the current slug; the renderer must not put it back.
    const all = hrefs(b);
    expect(all).not.toContain(`/sarkari-naukri/${SLUG}`);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(7);
  });

  it("does not repeat the pillar link, which the page already carries twice", () => {
    const b = block(markup(SIX));
    expect(hrefs(b)).not.toContain("/sarkari-naukri");
    expect(hrefs(b)).toContain("/sarkari-naukri/jobs/page/1");
  });
});

describe("nothing is claimed when there is nothing to suggest", () => {
  it("renders no block at all for an empty selection", () => {
    const html = markup([]);
    expect(block(html)).toBe("");
    expect(html).not.toContain("More vacancies");
  });

  it("says nothing about the corpus on an empty selection", () => {
    const html = markup([]);
    expect(html).not.toMatch(/no other vacancies/i);
    expect(html).not.toMatch(/no vacancies/i);
  });
});

describe("the block is an addition, not a rewrite", () => {
  it("keeps the record's own content and puts the block after it", () => {
    const html = markup(SIX);
    for (const heading of ["Quick Information", "Details"]) {
      expect(html).toContain(heading);
    }
    expect(html).not.toContain(">Important Dates<");
    expect(html).not.toContain(">Important Links<");
    expect(html).toContain("UP Asha Worker Bharti 2026");
    expect(html.indexOf("Quick Information")).toBeLessThan(html.indexOf('data-testid="more-vacancies"'));
  });
});

describe("the route is what supplies the selection", () => {
  const routeSource = readFileSync(fileURLToPath(new URL("./page.tsx", import.meta.url)), "utf8");

  it("passes related= into the detail view and reads it through the one selector", () => {
    expect(routeSource).toContain("selectRelatedVacancies(");
    expect(routeSource).toContain("related={related}");
    expect(routeSource).toContain("getAllSarkariNaukri()");
  });

  it("degrades to no block, never to a 500, when the sibling read fails", () => {
    // The optimistic sibling read must sit inside a try/catch that returns an empty selection:
    // the record's own page has already rendered from its own successful read.
    const fn = routeSource.slice(routeSource.indexOf("async function readMoreVacancies"));
    expect(fn.slice(0, 600)).toMatch(/try\s*\{[\s\S]*catch[\s\S]*return \[\]/);
  });
});
