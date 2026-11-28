// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

describe("Batch 16 shared targets and badges", () => {
  it("keeps header controls visually compact while giving each a 48 px hit area", () => {
    const header = read("components/navigation/HeaderMegaNav.tsx");
    const shell = read("components/layout/HeaderWithMenu.tsx");
    expect(header).toContain("gap-1.5 ml-auto");
    expect(header).toContain("after:[inset:-7px_0_-7px_-14px]");
    expect(header).toContain("after:[inset:-6px]");
    expect(shell).toContain("after:[inset:-6px]");
  });

  it("gives every footer link group a measured minimum target", () => {
    const footer = read("components/layout/Footer.tsx");
    expect(footer.match(/relative flex min-h-4 min-w-11 items-center/g)).toHaveLength(4);
    expect(footer.match(/space-y-7/g)).toHaveLength(3);
    expect(footer).toContain("gap-4 flex-wrap");
    expect(footer).toContain("after:[inset:-8px]");
    expect(footer).toContain("after:[inset:-16px_-7px]");
  });

  it("raises small status badges to 11 px with a 24 px minimum height", () => {
    for (const file of [
      "components/sarkari-naukri/SarkariNaukriList.tsx",
      "app/(public)/sarkari-naukri/[...segments]/SarkariNaukriDetailView.tsx",
      "app/(public)/search/page.tsx",
      "components/navigation/CategorySidebar.tsx",
      "components/navigation/CategoryPanel.tsx",
      "components/navigation/SubCategoryPanel.tsx",
      "components/navigation/PanelSearchInput.tsx",
      "components/navigation/ExamPanel.tsx",
    ]) {
      const source = read(file);
      expect(source).toContain("text-[11px]");
      expect(source).toContain("min-h-6");
      expect(source).not.toContain("text-[9px]");
    }
  });
});
