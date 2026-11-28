// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { AudienceGateway } from "@/components/homepage/AudienceGateway";
import { buildExamGroups } from "@/lib/homepage/examGroups";
import type { ExamEntity } from "@/types/exam";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("Batch 16 homepage priorities", () => {
  it("puts latest updates and compact categories before the long exam lists", () => {
    const source = read("app/page.tsx");
    expect(source.indexOf("<LatestUpdatesSection")).toBeLessThan(source.indexOf("<AudienceGateway"));
    expect(source.indexOf("<AudienceGateway")).toBeLessThan(source.indexOf("<SarkariNaukriSection"));
    expect(read("components/homepage/HomeSidebar.tsx")).toContain('className="hidden lg:flex flex-col gap-5"');
  });

  it("uses a two-column category gateway on phones with four real destinations", () => {
    const html = renderToStaticMarkup(createElement(AudienceGateway));
    expect(html).toContain("grid-cols-2");
    expect(html).toContain('href="/sarkari-naukri"');
    expect(html).toContain('href="/board-exam"');
    expect(html).toContain('href="/university-exam"');
    expect(html.match(/<a /g)).toHaveLength(4);
  });

  it("builds only the four rows each homepage tab can show", () => {
    const exams = Array.from({ length: 7 }, (_, i) => ({
      id: String(i),
      category: i < 5 ? "a" : "b",
    })) as ExamEntity[];
    const groups = buildExamGroups(exams, [
      { label: "All", slug: null },
      { label: "A", slug: "a" },
      { label: "B", slug: "b" },
    ]);
    expect(groups.all).toHaveLength(4);
    expect(groups.a).toHaveLength(4);
    expect(groups.b).toHaveLength(2);
    for (const file of ["SarkariNaukriClient.tsx", "EntranceExamClient.tsx", "BoardUniversityClient.tsx"]) {
      expect(read(`components/homepage/${file}`)).toContain("groups[active] ?? []");
    }
  });

  it("removes unprovable trust rankings from homepage and shared brand copy", () => {
    for (const file of ["app/page.tsx", "config/site.ts", "components/layout/Footer.tsx", "app/(public)/about/page.tsx", "lib/seo/metadata.ts", "app/api/og/route.tsx"]) {
      const source = read(file);
      expect(source).not.toMatch(/Most Trusted|most trusted|#1 Exam Portal/i);
    }
  });
});
