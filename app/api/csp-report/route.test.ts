/**
 * app/api/csp-report/route.test.ts — the endpoint's contract (owner batch 13, C1).
 *
 * The assertions that matter are the negative ones: the response is 204 whatever happens, the
 * log line contains the violated directive and two HOSTS and nothing else, an oversized body is
 * never logged, and the route cannot be used to write anything. The route is imported and called
 * directly — no server, no network — because the handler is a plain function of a Request.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cspReportLimiter } from "@/config/csp";
import * as route from "./route";

const NOWHERE = "http://localhost:3002/api/csp-report";

function post(body: string, headers: Record<string, string> = {}) {
  return new Request(NOWHERE, {
    method: "POST",
    headers: { "content-type": "application/csp-report", ...headers },
    body,
  });
}

const LEGACY = JSON.stringify({
  "csp-report": {
    "document-uri": "https://www.indianexaminfo.com/sarkari-naukri/up-x?v=1",
    "blocked-uri": "https://tracker.example.net/p.gif",
    "violated-directive": "img-src",
  },
});

const MODERN = JSON.stringify([
  {
    type: "csp-violation",
    body: {
      documentURL: "https://www.indianexaminfo.com/a",
      blockedURL: "https://cdn.example.org/s.js",
      effectiveDirective: "script-src",
    },
  },
]);

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  cspReportLimiter.reset();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("the endpoint", () => {
  it("answers 204 with no-store for a legacy report and logs directive + hosts only", async () => {
    const res = await route.POST(post(LEGACY));
    expect(res.status).toBe(204);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(warn).toHaveBeenCalledTimes(1);
    const line = String(warn.mock.calls[0][0]);
    expect(line).toBe("[csp-report] img-src blocked tracker.example.net on www.indianexaminfo.com");
  });

  it("logs no path, no query and no full URL", async () => {
    await route.POST(post(LEGACY));
    const line = String(warn.mock.calls[0][0]);
    expect(line).not.toContain("http");
    expect(line).not.toContain("/sarkari-naukri");
    expect(line).not.toContain("v=1");
  });

  it("reads the modern Reporting-API array too", async () => {
    const res = await route.POST(post(MODERN, { "content-type": "application/reports+json" }));
    expect(res.status).toBe(204);
    expect(String(warn.mock.calls[0][0])).toBe("[csp-report] script-src blocked cdn.example.org on www.indianexaminfo.com");
  });

  it("drops a body over the size limit without logging it", async () => {
    const huge = JSON.stringify({ "csp-report": { "violated-directive": "script-src", pad: "x".repeat(9000) } });
    const res = await route.POST(post(huge));
    expect(res.status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });

  it("honours a declared Content-Length over the limit", async () => {
    const res = await route.POST(post("{}", { "content-length": "999999" }));
    expect(res.status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });

  it("ignores invalid JSON and non-CSP payloads", async () => {
    expect((await route.POST(post("{not json"))).status).toBe(204);
    expect((await route.POST(post(JSON.stringify({ hello: "world" })))).status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });

  it("stops logging once the per-process limit is reached, still answering 204", async () => {
    for (let i = 0; i < 61; i++) await route.POST(post(LEGACY));
    expect(warn).toHaveBeenCalledTimes(60);
  });

  it("exposes no read path: only POST is exported", () => {
    expect(route.POST).toBeTypeOf("function");
    expect("GET" in route).toBe(false);
    expect("PUT" in route).toBe(false);
    expect("DELETE" in route).toBe(false);
  });
});
