/**
 * relatedVacancies.test.ts — the O1 contract (owner batch 12).
 *
 * The block exists for one measurable reason: 148 vacancy detail pages that no other page linked
 * to. Everything that could quietly break that is pinned here —
 *
 *  1. it never links to the page it is on (a self-link adds no inbound link to anyone);
 *  2. it never links to a `zz-test-` row (those must stay out of every aggregate surface);
 *  3. the set is SIX, deterministic and independent of the caller's list order, because the
 *     detail route is ISR and a set that reshuffled every regeneration would be a crawl churn;
 *  4. same-state first, then same-category, then the rest — the editorial order, not recency.
 */
import { describe, it, expect } from "vitest";
import {
  MAX_RELATED_VACANCIES, selectRelatedVacancies, vacancyHref, type RelatedVacancyRow,
} from "./relatedVacancies";

const row = (slug: string, over: Partial<RelatedVacancyRow> = {}): RelatedVacancyRow => ({
  slug,
  title: `Title ${slug}`,
  organization: "Some Department",
  status: "upcoming",
  updatedAt: "2026-10-01T00:00:00Z",
  ...over,
});

const CURRENT = { slug: "current-page", state: "uttar-pradesh", category: "teaching" };

describe("the block is at most six links", () => {
  it("takes exactly six out of a larger corpus", () => {
    const rows = Array.from({ length: 20 }, (_, i) => row(`job-${i}`));
    expect(selectRelatedVacancies(CURRENT, rows)).toHaveLength(MAX_RELATED_VACANCIES);
    expect(MAX_RELATED_VACANCIES).toBe(6);
  });

  it("returns what exists when the corpus is smaller, and nothing when it is only the page", () => {
    expect(selectRelatedVacancies(CURRENT, [row("a"), row("b")])).toHaveLength(2);
    expect(selectRelatedVacancies(CURRENT, [row("current-page")])).toEqual([]);
    expect(selectRelatedVacancies(CURRENT, [])).toEqual([]);
  });

  it("honours a smaller limit", () => {
    const rows = Array.from({ length: 9 }, (_, i) => row(`job-${i}`));
    expect(selectRelatedVacancies(CURRENT, rows, 3)).toHaveLength(3);
  });
});

describe("same state first, then same category, then the rest", () => {
  it("orders the three groups ahead of any date or recency signal", () => {
    // The "rest" rows are the freshest and the most actionable; they still come last, because
    // the group is the editorial intent (a reader of a UP teaching vacancy wants UP first).
    const picked = selectRelatedVacancies(CURRENT, [
      row("zz-rest-open", { status: "application-open", applicationEndDate: "2026-11-05", updatedAt: "2026-11-01T00:00:00Z" }),
      row("cat-bihar", { state: "bihar", category: "teaching" }),
      row("state-up", { state: "uttar-pradesh", category: "police" }),
    ]);
    expect(picked.map((r) => r.slug)).toEqual(["state-up", "cat-bihar", "zz-rest-open"]);
  });

  it("counts a row that matches both as same-state", () => {
    const picked = selectRelatedVacancies(CURRENT, [
      row("both", { state: "uttar-pradesh", category: "teaching" }),
      row("state-only", { state: "uttar-pradesh", category: "police" }),
    ]);
    expect(picked.map((r) => r.slug)).toEqual(["both", "state-only"]);
  });

  it("sorts inside a group with the clock-free pagination order", () => {
    const picked = selectRelatedVacancies(CURRENT, [
      row("up-done", { state: "uttar-pradesh", status: "completed" }),
      row("up-open", { state: "uttar-pradesh", status: "application-open", applicationEndDate: "2026-11-30" }),
    ]);
    // Actionable before terminal, exactly as compareForStablePagination decides.
    expect(picked.map((r) => r.slug)).toEqual(["up-open", "up-done"]);
  });

  it("does not invent a group when the page has no state or category", () => {
    const picked = selectRelatedVacancies({ slug: "cur", state: null, category: null }, [
      row("b", { state: null, category: null }),
      row("a", { state: "bihar", category: "police" }),
    ]);
    // No state and no category on the page means no group matches: a pure stable order.
    expect(picked.map((r) => r.slug)).toEqual(["a", "b"]);
  });
});

describe("exclusions", () => {
  it("never links to the page it is on", () => {
    const picked = selectRelatedVacancies(CURRENT, [
      row("current-page", { state: "uttar-pradesh", category: "teaching" }),
      row("other"),
    ]);
    expect(picked.map((r) => r.slug)).toEqual(["other"]);
  });

  it("leaves reference test rows out, whatever the state or category says", () => {
    const picked = selectRelatedVacancies(CURRENT, [
      row("zz-test-vacancy", { state: "uttar-pradesh", category: "teaching" }),
      row("real-one"),
    ]);
    expect(picked.map((r) => r.slug)).toEqual(["real-one"]);
  });

  it("drops an empty slug instead of rendering an anchor to nowhere", () => {
    const picked = selectRelatedVacancies(CURRENT, [row(""), row("   "), row("real")]);
    expect(picked.map((r) => r.slug)).toEqual(["real"]);
  });

  it("de-duplicates a slug the read returned twice", () => {
    const picked = selectRelatedVacancies(CURRENT, [
      row("dup", { status: "completed" }),
      row("dup", { status: "upcoming" }),
      row("other"),
    ]);
    expect(picked.map((r) => r.slug).sort()).toEqual(["dup", "other"]);
    expect(new Set(picked.map((r) => r.slug)).size).toBe(picked.length);
  });
});

describe("neighbours differ from page to page (the measured failure of the first version)", () => {
  // The first version took the TOP SIX of each group, so every page in a state linked the same six
  // records: batch 11's 149 orphans only fell to 140. These tests pin the property that made the
  // block worth shipping — spread, not concentration.
  const corpus = Array.from({ length: 8 }, (_, i) =>
    row(`up-vacancy-${i}`, { state: "uttar-pradesh", category: "teaching", updatedAt: `2026-10-0${i + 1}T00:00:00Z` }),
  );
  const pickFor = (slug: string) =>
    selectRelatedVacancies({ slug, state: "uttar-pradesh", category: "teaching" }, corpus).map((r) => r.slug);

  it("gives two pages in the same state different neighbours", () => {
    expect(pickFor("up-vacancy-0")).not.toEqual(pickFor("up-vacancy-3"));
  });

  it("leaves no record in the corpus without an inbound link from another page's block", () => {
    const inbound = new Set<string>();
    for (const r of corpus) for (const slug of pickFor(r.slug)) inbound.add(slug);
    expect([...inbound].sort()).toEqual(corpus.map((r) => r.slug).sort());
  });

  it("still never links a page to itself, across the whole corpus", () => {
    for (const r of corpus) expect(pickFor(r.slug)).not.toContain(r.slug);
  });

  it("is stable per page: the same page always gets the same six", () => {
    expect(pickFor("up-vacancy-5")).toEqual(pickFor("up-vacancy-5"));
  });
});

describe("determinism — a crawl must see the same six every regeneration", () => {
  it("gives the same answer for the corpus and for its reverse", () => {
    const rows = [
      row("up-1", { state: "uttar-pradesh", status: "application-open", applicationEndDate: "2026-12-01" }),
      row("up-2", { state: "uttar-pradesh", status: "result-declared" }),
      row("teach-1", { state: "bihar", category: "teaching", status: "admit-card-released", admitCardDate: "2026-11-20" }),
      row("teach-2", { state: "punjab", category: "teaching", status: "upcoming" }),
      row("rest-1", { status: "application-open", applicationEndDate: "2026-11-30" }),
      row("rest-2", { status: "cancelled" }),
      row("rest-3", { status: "exam-scheduled", examDate: "2026-12-15" }),
      row("dup-a", { updatedAt: "2026-10-05T00:00:00Z" }),
    ];
    const forward = selectRelatedVacancies(CURRENT, rows).map((r) => r.slug);
    const backward = selectRelatedVacancies(CURRENT, [...rows].reverse()).map((r) => r.slug);
    expect(backward).toEqual(forward);
    expect(new Set(forward).size).toBe(forward.length);
  });
});

describe("the link shape", () => {
  it("vacancyHref is the canonical flat URL, never a category-prefixed one", () => {
    expect(vacancyHref("up-asha-worker-bharti-2026-varanasi"))
      .toBe("/sarkari-naukri/up-asha-worker-bharti-2026-varanasi");
  });

  it("every selected row yields a flat href that is unique", () => {
    const picked = selectRelatedVacancies(CURRENT, Array.from({ length: 10 }, (_, i) => row(`job-${i}`)));
    const hrefs = picked.map((r) => vacancyHref(r.slug));
    expect(hrefs.every((h) => /^\/sarkari-naukri\/[a-z0-9-]+$/.test(h))).toBe(true);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
