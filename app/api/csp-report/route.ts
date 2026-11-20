/**
 * app/api/csp-report/route.ts — the collector for the report-only CSP (owner batch 13, C1).
 *
 * WHAT IT DOES: receives a browser's CSP violation report, reduces it to three strings
 * (violated directive, host of the blocked URI, host of the document), writes ONE warn line,
 * and answers 204. Nothing is stored, nothing is forwarded, and nothing here is ever enforced.
 *
 * WHAT IT DELIBERATELY DROPS
 *   - the request body as a whole: it can carry a document URL with a query string, a referrer
 *     or a stack trace. The log line never contains the body, only the two hosts and the
 *     directive name, because a path is already more than this needs.
 *   - any body over 8 KB, unread beyond the point where the limit is exceeded.
 *   - every report after 60 a minute per process: the limiter's whole purpose is that a
 *     hostile or looping page cannot turn a diagnostic into a log flood. A rate-limited report
 *     is dropped SILENTLY — logging the drop would recreate the flood it prevents.
 *
 * WHY 204 FOR EVERYTHING: a browser ignores the response of a report POST. Returning 400 for a
 * shape we do not understand would only fill the host's access log with failures that the
 * page cannot act on.
 */
import { NextResponse } from "next/server";
import { CSP_REPORT_MAX_BYTES, cspReportLimiter, summarizeCspReport } from "@/config/csp";

export const runtime = "nodejs";
// A report endpoint must never be prerendered, cached or coalesced.
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

function accepted(): NextResponse {
  return new NextResponse(null, { status: 204, headers: NO_STORE });
}

export async function POST(request: Request): Promise<NextResponse> {
  // 1. Size. A browser always sends Content-Length for these; the second check covers a
  //    chunked body whose length is only known after it has been read.
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > CSP_REPORT_MAX_BYTES) return accepted();

  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > CSP_REPORT_MAX_BYTES) return accepted();

  // 2. Rate. Dropped reports are silent by design (see the header comment).
  if (!cspReportLimiter.take()) return accepted();

  // 3. Shape. A payload that is not a CSP report is ignored, not logged.
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return accepted();
  }
  const summary = summarizeCspReport(payload);
  if (!summary) return accepted();

  console.warn(`[csp-report] ${summary.directive} blocked ${summary.blockedHost} on ${summary.documentHost}`);
  return accepted();
}
