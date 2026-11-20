/**
 * config/csp.ts — the site's Content-Security-Policy in ONE place (owner batch 13, C1).
 *
 * What the live site already sends is built from this exact list, so a report-only run can
 * only ever describe the policy that is already in force. Nothing here is enforced by adding
 * it: `Content-Security-Policy-Report-Only` makes a browser REPORT, never block.
 *
 * THE FLAG IS OFF BY DEFAULT and is read on the server (not a NEXT_PUBLIC_* value), so turning
 * it on is an env change plus a restart — not a rebuild of the client bundle:
 *
 *     CSP_REPORT_ONLY=true
 *
 * WHY A REPORT-ONLY RUN IS WORTH ANYTHING HERE. The host appends `, upgrade-insecure-requests`
 * to the enforced header (a comma, not a semicolon — see docs/status/csp-batch-13.md), which
 * makes that whole last directive unparseable in a browser. A second header whose output we
 * control is how the directives that actually reach the browser get separated from the one the
 * host appends.
 *
 * WHY BOTH report-uri AND report-to. `report-uri` is what every current browser honours
 * inside the policy itself; `report-to` is the Reporting API name and only works when the
 * companion `Reporting-Endpoints` response header names the same group. Emitting one without
 * the other loses either older browsers or the modern path, so both are exported here and
 * emitted together by next.config.ts.
 */

/** The directive list. Order is the emitted order; join with "; ". */
export const CSP_DIRECTIVES: readonly string[] = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://pagead2.googlesyndication.com https://partner.googleadservices.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: https://*.supabase.co https://images.unsplash.com",
  "connect-src 'self' https://*.supabase.co https://www.googletagmanager.com https://www.google-analytics.com",
  "frame-src https://www.googletagmanager.com https://td.doubleclick.net",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];

/** The enforced header value, byte-for-byte what next.config.ts has always sent. */
export const CSP_POLICY = CSP_DIRECTIVES.join("; ");

/** Where the browser posts violations. Same-origin, POST-only, 204, logs nothing personal. */
export const CSP_REPORT_PATH = "/api/csp-report";

/** Reporting API endpoint name used by `report-to`. */
const REPORT_GROUP = "csp";

/**
 * True only when CSP_REPORT_ONLY is exactly "true". Default off.
 *
 * The flag is read when next.config.ts runs `headers()`, and Next snapshots the result into
 * .next/routes-manifest.json at BUILD time — so flipping it needs a rebuild, not a restart.
 * (Verified: a server started with CSP_REPORT_ONLY=true against a build made without it sends
 * no report-only header.) An env-gated header cannot be turned on in production by accident,
 * because production is built from the committed tree with the flag unset.
 *
 * Takes a plain record rather than NodeJS.ProcessEnv so a test can pass `{}` — the Next type
 * augmentation makes NODE_ENV required on ProcessEnv.
 */
export function cspReportOnlyEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.CSP_REPORT_ONLY === "true";
}

/**
 * The report-only header value: the SAME directives, plus both reporting mechanisms so the
 * endpoint works in Chrome (report-to) and in browsers that only know report-uri.
 * `report-sample` keeps ~40 characters of the offending inline script in the report; that is
 * page content, not reader data, and it is the difference between "inline script blocked" and
 * "inline script blocked, and here is which one".
 */
export function cspReportOnlyPolicy(path: string = CSP_REPORT_PATH): string {
  return `${CSP_POLICY}; report-uri ${path}; report-to ${REPORT_GROUP}; report-sample`;
}

/** Value of the companion Reporting-Endpoints header for cspReportOnlyPolicy(). */
export function reportingEndpointsHeader(path: string = CSP_REPORT_PATH): string {
  return `${REPORT_GROUP}="${path}"`;
}

/**
 * A per-process token window. Deliberately not distributed: reports are diagnostics, and a
 * per-instance cap is enough to stop a hostile page from filling a log. Returns true while
 * the caller is inside the limit.
 */
export function createRateLimiter(opts: { limit: number; windowMs: number; now?: () => number }) {
  const now = opts.now ?? Date.now;
  let windowStart = 0;
  let used = 0;
  return {
    take(): boolean {
      const t = now();
      if (t - windowStart >= opts.windowMs) {
        windowStart = t;
        used = 0;
      }
      if (used >= opts.limit) return false;
      used++;
      return true;
    },
    /** Test hook: forget the current window. */
    reset(): void {
      windowStart = 0;
      used = 0;
    },
  };
}

/** The one limiter the route uses: 60 reports a minute per process. */
export const cspReportLimiter = createRateLimiter({ limit: 60, windowMs: 60_000 });

/** Bodies larger than this are dropped unread (a real report is ~600 bytes). */
export const CSP_REPORT_MAX_BYTES = 8192;

export type CspReportSummary = {
  directive: string;
  blockedHost: string;
  documentHost: string;
};

/** Hosts and sentinels, never paths: a document-uri path can contain a reader's query. */
function hostOf(raw: unknown): string {
  if (typeof raw !== "string" || raw === "") return "-";
  const s = raw.trim();
  if (/^(inline|eval|data|blob|self|wasm-eval)$/i.test(s)) return s.toLowerCase();
  try {
    const u = new URL(s.startsWith("//") ? `https:${s}` : s);
    return u.host || "-";
  } catch {
    return "-";
  }
}

/**
 * Reduce either wire shape to three strings. Accepts:
 *   legacy   {"csp-report": {...}}                      (application/csp-report)
 *   modern   [{type:"csp-violation", body:{...}}]        (application/reports+json)
 * Returns null when the payload is not a CSP report at all, so the route can stay silent.
 */
export function summarizeCspReport(payload: unknown): CspReportSummary | null {
  if (!payload || typeof payload !== "object") return null;
  const list = Array.isArray(payload) ? payload : [payload];
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const body = (e["csp-report"] as Record<string, unknown> | undefined) ?? (e.body as Record<string, unknown> | undefined);
    if (!body || typeof body !== "object") continue;
    const directive =
      body["violated-directive"] ?? body.violatedDirective ?? body["effective-directive"] ?? body.effectiveDirective;
    // No directive name means this is not a CSP violation (the Reporting API also carries
    // deprecation and intervention reports through the same endpoint). Ignore, do not log.
    if (typeof directive !== "string" || directive === "") continue;
    const blocked = body["blocked-uri"] ?? body.blockedURL ?? body.blockedUri;
    const documentUri = body["document-uri"] ?? body.documentURL ?? body.documentUri;
    return {
      directive: directive.slice(0, 80),
      blockedHost: hostOf(blocked),
      documentHost: hostOf(documentUri),
    };
  }
  return null;
}
