// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getNavigationPillarSummaries } from "@/services/navigationService";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("HeaderMegaNav lazy trees", () => {
  it("sends only five pillar summaries in initial HTML", () => {
    const summaries = getNavigationPillarSummaries();
    expect(summaries).toHaveLength(5);
    expect(summaries.every((item) => !("nodes" in item))).toBe(true);
    expect(read("components/layout/HeaderWithMenu.tsx")).toContain("getNavigationPillarSummaries()");
    expect(read("components/layout/HeaderWithMenu.tsx")).not.toContain("getCategoryList");
  });

  it("fetches full trees on first open and reuses them", () => {
    const source = read("components/navigation/HeaderMegaNav.tsx");
    expect(source).toContain('fetch("/api/navigation", { cache: "force-cache" })');
    expect(source).toContain("if (trees.length > 0 || loading) return;");
    expect(source).toContain("mobileOpen && trees.length > 0");
    expect(source).toContain("pillars={trees}");
    expect(read("app/api/navigation/route.ts")).toContain("getNavigationTrees()");
  });
});
