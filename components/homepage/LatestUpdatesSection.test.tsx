// @vitest-environment node
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { LatestUpdatesSection } from "./LatestUpdatesSection";
import type { ContentPost } from "@/types/exam";

const bulletin = {
  id: "b1", slug: "bulletin-1", title: "Result declared", excerpt: "Official result available.",
  status: "published", publishedAt: "2026-11-27T10:00:00Z", updatedAt: "2026-11-27T10:00:00Z",
  section: "bulletin", bulletinKind: "result", bulletinDate: "2026-11-26", sourceLink: "https://official.example/result", linkedVerified: false,
} as unknown as ContentPost;

describe("LatestUpdatesSection public bulletins", () => {
  it("shows date, summary, official link and an unverified mark", () => {
    const html = renderToStaticMarkup(createElement(LatestUpdatesSection, { posts: [bulletin] }));
    expect(html).toContain("Result declared");
    expect(html).toContain("Official result available.");
    expect(html).toContain("https://official.example/result");
    expect(html).toContain("Unverified");
    expect(html).toContain("26 Nov 2026");
  });
  it("renders nothing for an empty pool", () => {
    expect(renderToStaticMarkup(createElement(LatestUpdatesSection, { posts: [] }))).toBe("");
  });
});
