// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "../..");
const pages = ["about", "privacy-policy", "disclaimer", "contact"];

describe("Batch 15 — bilingual trust and legal fallbacks", () => {
  it.each(pages)("%s has Hindi content and says it is not a government site", (slug) => {
    const source = readFileSync(resolve(root, `app/(public)/${slug}/page.tsx`), "utf8");
    expect(source).toMatch(/lang="hi"/);
    expect(source).toMatch(/[ऀ-ॿ]/);
    expect(source).toMatch(/not a government website|not affiliated|सरकारी वेबसाइट नहीं/);
  });
  it.each(["about", "privacy-policy", "disclaimer"])("%s keeps the Hindi fallback when CMS content is English-only", (slug) => {
    const source = readFileSync(resolve(root, `app/(public)/${slug}/page.tsx`), "utf8");
    expect(source).toContain("const hasHindiContent = /[ऀ-ॿ]/.test(page?.content ?? \"\");");
    expect(source).toContain("{!hasHindiContent && (");
  });
  it("the consent banner is bilingual and keeps equal-prominence choices", () => {
    const source = readFileSync(resolve(root, "components/analytics/ConsentBanner.tsx"), "utf8");
    expect(source).toContain("Decline");
    expect(source).toContain("अस्वीकार");
    expect(source).toContain("Accept");
    expect(source).toContain("स्वीकार");
    expect(source).toContain("Learn more");
    expect(source).toContain("अधिक जानें");
    expect(source).toMatch(/lang="hi"/);
    expect(source).toContain("not a government website");
    expect(source).toContain("सरकारी वेबसाइट नहीं");
  });
});
