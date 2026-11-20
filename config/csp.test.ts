/**
 * config/csp.test.ts — the invariants of the policy and the report reducer (owner batch 13, C1).
 *
 * The first test is the one that matters most: the ENFORCED header must stay byte-for-byte what
 * the site already sends. Refactoring the list into its own module is only safe if that string
 * is pinned, because a changed enforced policy is a change to production behaviour that this
 * batch is forbidden from making.
 */
import { describe, expect, it } from "vitest";
import {
  CSP_DIRECTIVES,
  CSP_POLICY,
  cspReportOnlyEnabled,
  cspReportOnlyPolicy,
  createRateLimiter,
  reportingEndpointsHeader,
  summarizeCspReport,
} from "./csp";

/** Exactly the value next.config.ts sent before this module existed (batch 12 and earlier). */
const ENFORCED_BEFORE_REFACTOR =
  "default-src 'self'; " +
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://pagead2.googlesyndication.com https://partner.googleadservices.com; " +
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
  "font-src 'self' https://fonts.gstatic.com; " +
  "img-src 'self' data: https://*.supabase.co https://images.unsplash.com; " +
  "connect-src 'self' https://*.supabase.co https://www.googletagmanager.com https://www.google-analytics.com; " +
  "frame-src https://www.googletagmanager.com https://td.doubleclick.net; " +
  "frame-ancestors 'none'; " +
  "base-uri 'self'; " +
  "form-action 'self'";

describe("the enforced policy is unchanged by the refactor", () => {
  it("is byte-for-byte the header the site already sent", () => {
    expect(CSP_POLICY).toBe(ENFORCED_BEFORE_REFACTOR);
  });

  it("ends on a complete directive, because the host appends `, upgrade-insecure-requests`", () => {
    expect(CSP_POLICY.endsWith("form-action 'self'")).toBe(true);
    expect(CSP_POLICY.endsWith(";")).toBe(false);
  });

  it("names no source twice inside one directive", () => {
    for (const directive of CSP_DIRECTIVES) {
      const [name, ...sources] = directive.split(/\s+/);
      expect(new Set(sources).size, `${name} repeats a source`).toBe(sources.length);
    }
  });

  it("never allows eval and never allows a wildcard script source", () => {
    expect(CSP_POLICY).not.toContain("unsafe-eval");
    expect(CSP_POLICY).not.toContain("script-src *");
  });
});

describe("the report-only policy", () => {
  it("is off unless CSP_REPORT_ONLY is exactly 'true'", () => {
    expect(cspReportOnlyEnabled({})).toBe(false);
    expect(cspReportOnlyEnabled({ CSP_REPORT_ONLY: "1" })).toBe(false);
    expect(cspReportOnlyEnabled({ CSP_REPORT_ONLY: "TRUE" })).toBe(false);
    expect(cspReportOnlyEnabled({ CSP_REPORT_ONLY: "true" })).toBe(true);
  });

  it("carries the same directives and adds only the reporting tokens", () => {
    const policy = cspReportOnlyPolicy();
    expect(policy.startsWith(CSP_POLICY)).toBe(true);
    expect(policy).toContain("report-uri /api/csp-report");
    expect(policy).toContain("report-to csp");
    expect(policy).toContain("report-sample");
  });

  it("names the same endpoint in the companion Reporting-Endpoints header", () => {
    expect(reportingEndpointsHeader()).toBe('csp="/api/csp-report"');
    expect(cspReportOnlyPolicy("/x")).toContain("report-uri /x");
  });
});

describe("the rate limiter", () => {
  it("allows the limit, refuses the next, and forgets after the window", () => {
    let t = 1_000;
    const lim = createRateLimiter({ limit: 3, windowMs: 1_000, now: () => t });
    expect([lim.take(), lim.take(), lim.take()]).toEqual([true, true, true]);
    expect(lim.take()).toBe(false);
    t += 1_000;
    expect(lim.take()).toBe(true);
  });

  it("reset() reopens the window", () => {
    const lim = createRateLimiter({ limit: 1, windowMs: 10_000, now: () => 5 });
    expect(lim.take()).toBe(true);
    expect(lim.take()).toBe(false);
    lim.reset();
    expect(lim.take()).toBe(true);
  });
});

describe("summarizeCspReport", () => {
  it("reads the legacy csp-report shape", () => {
    expect(
      summarizeCspReport({
        "csp-report": {
          "document-uri": "https://www.indianexaminfo.com/sarkari-naukri/x?a=1",
          "blocked-uri": "https://evil.example.com/a.js",
          "violated-directive": "script-src",
        },
      }),
    ).toEqual({ directive: "script-src", blockedHost: "evil.example.com", documentHost: "www.indianexaminfo.com" });
  });

  it("reads the modern Reporting-API array shape", () => {
    expect(
      summarizeCspReport([
        {
          type: "csp-violation",
          body: {
            documentURL: "https://www.indianexaminfo.com/p",
            blockedURL: "https://cdn.example.net/x.js",
            effectiveDirective: "img-src",
          },
        },
      ]),
    ).toEqual({ directive: "img-src", blockedHost: "cdn.example.net", documentHost: "www.indianexaminfo.com" });
  });

  it("keeps the host and drops the path and query", () => {
    const s = summarizeCspReport({
      "csp-report": {
        "document-uri": "https://www.indianexaminfo.com/a/b?utm=1&q=secret",
        "blocked-uri": "inline",
        "violated-directive": "script-src",
      },
    });
    expect(JSON.stringify(s)).not.toContain("secret");
    expect(JSON.stringify(s)).not.toContain("/a/b");
    expect(s?.blockedHost).toBe("inline");
  });

  it("returns null for anything that is not a CSP report", () => {
    expect(summarizeCspReport(null)).toBeNull();
    expect(summarizeCspReport("string")).toBeNull();
    expect(summarizeCspReport({ hello: "world" })).toBeNull();
    // The Reporting API delivers deprecation and intervention reports to the same endpoint.
    expect(summarizeCspReport([{ type: "deprecation", body: { id: "x" } }])).toBeNull();
    expect(summarizeCspReport({ "csp-report": { "blocked-uri": "https://a.example" } })).toBeNull();
  });
});
