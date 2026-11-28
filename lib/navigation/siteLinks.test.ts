// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getNavigationPillarSummaries } from "@/services/navigationService";
import { STATIC_NAVIGATION_TREES, STATIC_QUICK_ACCESS } from "@/lib/navigation/static-data";
import { resolveSiteHref, SITE_LINKS } from "./siteLinks";

const root = resolve(__dirname, "../..");

describe("shared header/footer link authority", () => {
  it("uses the same canonical pillar destinations", () => {
    expect(getNavigationPillarSummaries().map((item) => item.href)).toEqual([
      SITE_LINKS.pillars.governmentJobs.href,
      SITE_LINKS.pillars.admissions.href,
      SITE_LINKS.pillars.boardExams.href,
      SITE_LINKS.pillars.university.href,
      SITE_LINKS.pillars.news.href,
    ]);
  });

  it("repairs a known footer label or URL that drifted", () => {
    expect(resolveSiteHref("CMS custom label", "/sarkari-naukri/railway")).toBe("/sarkari-naukri/railways");
    expect(resolveSiteHref("CMS custom label", "/admission/mba/cat")).toBe("/admission/management/cat");
    expect(resolveSiteHref("CMS custom label", "/board-exam/cbse/class-12/")).toBe("/board-exam/state/cbse/cbse-class-12");
    expect(resolveSiteHref("CMS custom label", "/board-exam/university/ignou")).toBe("/university-exam/open-university/ignou-exam");
    expect(resolveSiteHref("CMS custom label", "/government-exam/ssc")).toBe("/sarkari-naukri/ssc");
    expect(resolveSiteHref("CMS-only page", "/cms-only")).toBe("/cms-only");
    expect(resolveSiteHref("External", "https://example.com/path")).toBe("https://example.com/path");
  });

  it("routes every CMS footer item through the shared resolver", () => {
    const source = readFileSync(resolve(root, "components/layout/Footer.tsx"), "utf8");
    expect(source).toContain("url: resolveSiteHref(item.label, item.url)");
    expect(source).toContain("SITE_LINKS.footer.privacy.href");
  });

  it("keeps header trees and quick links on the same canonical destinations", () => {
    const nodes = STATIC_NAVIGATION_TREES.flatMap((tree) =>
      tree.nodes.flatMap((node) => [node, ...(node.children ?? [])]),
    );
    const pathFor = (label: string) => nodes.find((node) => node.label === label)?.path;
    expect(pathFor("CAT")).toBe(SITE_LINKS.footer.cat.href.slice(1));
    expect(pathFor("MBA")).toBe(SITE_LINKS.navigation.management.href.slice(1));
    expect(pathFor("CBSE Class 12")).toBe(SITE_LINKS.footer.cbseClass12.href.slice(1));
    expect(pathFor("UP Board Result")).toBe(SITE_LINKS.navigation.upBoardResult.href.slice(1));
    expect(pathFor("IGNOU")).toBe(SITE_LINKS.footer.ignou.href.slice(1));
    expect(STATIC_QUICK_ACCESS.find((item) => item.label === "CAT")?.href).toBe(SITE_LINKS.footer.cat.href);
    expect(STATIC_QUICK_ACCESS.find((item) => item.label === "CBSE Date Sheet")?.href).toBe(SITE_LINKS.navigation.cbseDateSheet.href);
  });

  it("does not retain known dead or redirecting navigation paths", () => {
    const hrefs = Object.values(SITE_LINKS).flatMap((group) => Object.values(group).map((link) => link.href));
    for (const href of hrefs) {
      expect(href).not.toContain("/admission/mba");
      expect(href).not.toContain("/board-exam/cbse/class-");
      expect(href).not.toContain("/board-exam/university/ignou");
      expect(href).not.toContain("/up-board/up-board-12th-result");
    }
  });
});
