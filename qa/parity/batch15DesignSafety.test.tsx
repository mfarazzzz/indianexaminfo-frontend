// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "../..");

describe("Batch 15 design safety fixes", () => {
  it("calls the listing count published rather than implying every row is open", () => {
    const source = readFileSync(resolve(root, "app/(public)/sarkari-naukri/page.tsx"), "utf8");
    expect(source).toContain("published listings");
    expect(source).not.toContain("active listings");
  });

  it.each([
    "app/(public)/sarkari-naukri/page.tsx",
    "app/(public)/sarkari-naukri/[...segments]/SarkariNaukriDetailView.tsx",
    "components/exam/EntityDetailPage.tsx",
  ])("%s leaves the single main landmark to the root layout", (file) => {
    const source = readFileSync(resolve(root, file), "utf8");
    expect(source).not.toMatch(/<main(?:\s|>)/);
  });
});
