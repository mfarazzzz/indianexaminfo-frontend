import Link from "next/link";
import { SARKARI_LABELS } from "@/lib/sarkari/labels";
import type { SarkariNaukriItem } from "@/services/sarkariNaukriService";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { sarkariCategoryLabel } from "@/lib/sarkari/categories";
import { AdSlot } from "@/components/ads/AdSlot";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildSarkariJobPostingSchema } from "@/lib/seo/structured-data";
import { deriveVacancyStatus, vacancyStatusLabel, vacancyStatusColor } from "@/lib/sarkari/deriveStatus";
import { showsSeededStatistics } from "@/lib/sarkari/verification";
import { siteConfig } from "@/config/site";
import { MoreVacancies } from "@/components/sarkari-naukri/MoreVacancies";
import type { RelatedVacancyRow } from "@/lib/sarkari/relatedVacancies";

/**
 * J4 ship toggle (owner decides whether it ships on). When true, a vacancy page
 * whose row has not been verified (verified_at IS NULL) shows one plain line
 * near the top. Flip to false to hide the notice without touching the markup.
 */
const SHOW_UNVERIFIED_NOTICE = true;

type Props = {
  item: SarkariNaukriItem;
  slug: string;
  /** Single IST "today" (getTodayIST) — gates the JobPosting to an open window. */
  todayISO: string;
  /**
   * Other published records for the "More vacancies" block (owner batch 12, O1). Selected by
   * lib/sarkari/relatedVacancies in the ROUTE, not here: this component stays a pure function
   * of its props (the jobposting test renders it to static markup with no data layer). Optional
   * and defaulting to none, because an empty block renders nothing at all.
   */
  related?: readonly RelatedVacancyRow[];
};

export function SarkariNaukriDetailView({ item, slug, todayISO, related }: Props) {
  const isExam = item.recruitmentType === "exam";
  const derivedStatus = deriveVacancyStatus(item, todayISO);
  const pageUrl = `${siteConfig.url}/sarkari-naukri/${slug}`;
  const jobPosting = buildSarkariJobPostingSchema(item, pageUrl, todayISO);
  /**
   * S0-3 (owner decision 2026-09-28): a vacancy nobody has checked against the
   * official notification shows NO seeded number. ONE gate for every numeric
   * claim below, from lib/sarkari/verification.ts - the same verified_at switch
   * result_date (G2) and the result/merit link (L4) already obey.
   * Gated: total_candidates (361/361 rows seeded), pass_percentage (60/361),
   * cutoff_marks (60/361), vacancy_count (0/361 today, seeded when present).
   * NOT gated: title, organisation, state/category, the prose Details block and
   * the dates - those are what the reader acts on, and the unverified notice
   * above always states that none of it has been checked.
   */
  const showSeededStats = showsSeededStatistics(item);
  const hasImportantDates = !!(
    item.notificationDate || item.applicationStartDate || item.applicationEndDate ||
    (isExam && (item.examDate || item.admitCardDate || item.answerKeyDate)) ||
    (!isExam && (item.interviewDate || item.documentVerificationDate || item.meritListDate))
  );
  const hasImportantLinks = !!(
    item.applicationUrl || (item.resultUrl && item.verifiedAt) || item.officialNotificationUrl ||
    (isExam && item.admitCardUrl) || (!isExam && item.meritListUrl)
  );

  return (
    <div className="container mx-auto px-4 py-4">
      {jobPosting && <JsonLd data={jobPosting} />}

      <Breadcrumb items={[
        { name: SARKARI_LABELS.root, href: "/sarkari-naukri" },
        { name: isExam ? SARKARI_LABELS.exams : SARKARI_LABELS.vacancies, href: isExam ? "/sarkari-naukri/exam" : "/sarkari-naukri/bharti" },
        { name: item.title, href: `/sarkari-naukri/${slug}` },
      ]} />

      <div className="flex justify-center mb-4">
        <AdSlot position="detail-top" size="728x90" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6">
        <div>
          {/* Header */}
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-2">
              <span className={`inline-flex min-h-6 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${isExam ? "bg-blue-100 text-blue-700" : "bg-green-100 text-green-700"}`}>
                {isExam ? SARKARI_LABELS.exams : SARKARI_LABELS.vacancies}
              </span>
              <span className={`inline-flex min-h-6 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${vacancyStatusColor(derivedStatus)}`}>
                {vacancyStatusLabel(derivedStatus)}
              </span>
              {item.isNew && <span className="inline-flex min-h-6 items-center rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">NEW</span>}
            </div>
            <h1 className="font-heading font-bold text-2xl text-gray-900 mb-2">{item.title}</h1>
            {item.titleHindi && <p lang="hi" className="text-base text-gray-600 mb-2">{item.titleHindi}</p>}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-500 [&>span:not(:first-child)]:before:content-['·'] [&>span:not(:first-child)]:before:mr-2 [&>span:not(:first-child)]:before:text-gray-300">
              <span>{item.organization}</span>
              {item.state && item.state !== "all-india" && <span className="capitalize">{item.state.replace(/-/g, " ")}</span>}
              {item.state === "all-india" && <span>All India</span>}
              {showSeededStats && item.vacancyCount && <span>{item.vacancyCount.toLocaleString("en-IN")} vacancies</span>}
              {item.category && <span className="capitalize">{item.category.replace(/-/g, " ")}</span>}
            </div>
          </div>

          {/* J4: unverified notice — one plain line, no icon (gated by SHOW_UNVERIFIED_NOTICE) */}
          {SHOW_UNVERIFIED_NOTICE && !item.verifiedAt && (
            <p className="mb-6 text-sm leading-relaxed text-gray-600">
              <span lang="hi" className="block">यह जानकारी अभी आधिकारिक अधिसूचना से सत्यापित नहीं है। आवेदन से पहले विभाग की आधिकारिक वेबसाइट अवश्य देखें।</span>
              <span className="mt-0.5 block text-xs text-gray-500">
                This information has not yet been verified against the official notification. Please check the department&rsquo;s official website before applying.
              </span>
            </p>
          )}

          {/* Quick Info Table */}
          <div className="bg-card border border-border rounded-lg overflow-hidden mb-6">
            <div className="bg-gray-50 px-4 py-2 border-b border-border">
              <h2 className="font-heading font-semibold text-sm text-gray-800">Quick Information</h2>
            </div>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-border">
                <tr><th scope="row" className="px-4 py-2.5 text-left font-normal text-gray-500 w-40">Organization</th><td className="px-4 py-2.5 font-medium text-gray-900">{item.organization}</td></tr>
                {item.department && item.department !== item.organization && <tr><th scope="row" className="px-4 py-2.5 text-left font-normal text-gray-500">Department</th><td className="px-4 py-2.5 text-gray-900">{item.department}</td></tr>}
                {showSeededStats && item.vacancyCount && <tr><th scope="row" className="px-4 py-2.5 text-left font-normal text-gray-500">Total Vacancies</th><td className="px-4 py-2.5 font-semibold text-gray-900">{item.vacancyCount.toLocaleString("en-IN")}</td></tr>}
                {item.eligibility && <tr><th scope="row" className="px-4 py-2.5 text-left font-normal text-gray-500">Eligibility</th><td className="px-4 py-2.5 text-gray-900">{item.eligibility}</td></tr>}
                {item.ageLimit && <tr><th scope="row" className="px-4 py-2.5 text-left font-normal text-gray-500">Age Limit</th><td className="px-4 py-2.5 text-gray-900">{item.ageLimit}</td></tr>}
                {item.payScale && <tr><th scope="row" className="px-4 py-2.5 text-left font-normal text-gray-500">Salary / Pay Scale</th><td className="px-4 py-2.5 text-gray-900">{item.payScale}</td></tr>}
                {isExam && item.examMode && <tr><th scope="row" className="px-4 py-2.5 text-left font-normal text-gray-500">Exam Mode</th><td className="px-4 py-2.5 text-gray-900 capitalize">{item.examMode}</td></tr>}
                {showSeededStats && item.cutoffMarks && <tr><th scope="row" className="px-4 py-2.5 text-left font-normal text-gray-500">Cutoff Marks</th><td className="px-4 py-2.5 text-gray-900">{item.cutoffMarks}</td></tr>}
                {showSeededStats && item.totalCandidates && <tr><th scope="row" className="px-4 py-2.5 text-left font-normal text-gray-500">Total Candidates</th><td className="px-4 py-2.5 text-gray-900">{item.totalCandidates.toLocaleString("en-IN")}</td></tr>}
                {showSeededStats && item.passPercentage && <tr><th scope="row" className="px-4 py-2.5 text-left font-normal text-gray-500">Pass Percentage</th><td className="px-4 py-2.5 text-gray-900">{item.passPercentage}%</td></tr>}
              </tbody>
            </table>
          </div>

          {/* Important Dates */}
          {hasImportantDates && (
          <div className="bg-card border border-border rounded-lg overflow-hidden mb-6">
            <div className="bg-gray-50 px-4 py-2 border-b border-border">
              <h2 className="font-heading font-semibold text-sm text-gray-800">Important Dates</h2>
            </div>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-border">
                {item.notificationDate && <tr><td className="px-4 py-2.5 text-gray-500 w-48">Notification Date</td><td className="px-4 py-2.5 text-gray-900">{new Date(item.notificationDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</td></tr>}
                {item.applicationStartDate && <tr><td className="px-4 py-2.5 text-gray-500">Application Start</td><td className="px-4 py-2.5 text-gray-900">{new Date(item.applicationStartDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</td></tr>}
                {item.applicationEndDate && <tr><td className="px-4 py-2.5 text-gray-500">Application End</td><td className="px-4 py-2.5 font-semibold text-red-600">{new Date(item.applicationEndDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</td></tr>}
                {isExam && item.examDate && <tr><td className="px-4 py-2.5 text-gray-500">Exam Date</td><td className="px-4 py-2.5 text-gray-900">{new Date(item.examDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</td></tr>}
                {isExam && item.admitCardDate && <tr><td className="px-4 py-2.5 text-gray-500">Admit Card Date</td><td className="px-4 py-2.5 text-gray-900">{new Date(item.admitCardDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</td></tr>}
                {isExam && item.answerKeyDate && <tr><td className="px-4 py-2.5 text-gray-500">Answer Key Date</td><td className="px-4 py-2.5 text-gray-900">{new Date(item.answerKeyDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</td></tr>}
                {/* G2: result_date is SEED data on sarkari_naukri (unverified), so it is
                    not shown to readers. The column is kept for future editorial use. */}
                {!isExam && item.interviewDate && <tr><td className="px-4 py-2.5 text-gray-500">Interview Date</td><td className="px-4 py-2.5 text-gray-900">{new Date(item.interviewDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</td></tr>}
                {!isExam && item.documentVerificationDate && <tr><td className="px-4 py-2.5 text-gray-500">Document Verification</td><td className="px-4 py-2.5 text-gray-900">{new Date(item.documentVerificationDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</td></tr>}
                {!isExam && item.meritListDate && <tr><td className="px-4 py-2.5 text-gray-500">Merit List Date</td><td className="px-4 py-2.5 text-gray-900">{new Date(item.meritListDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</td></tr>}
              </tbody>
            </table>
          </div>
          )}

          {/* Important Links */}
          {hasImportantLinks && (
          <div className="bg-card border border-border rounded-lg overflow-hidden mb-6">
            <div className="bg-gray-50 px-4 py-2 border-b border-border">
              <h2 className="font-heading font-semibold text-sm text-gray-800">Important Links</h2>
            </div>
            <div className="p-4 flex flex-wrap gap-3">
              {item.applicationUrl && (
                <a href={item.applicationUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 transition-colors">
                  Apply Online →
                </a>
              )}
              {/* L4: result/merit link is SEED data until verified, so it renders
                  only when verified_at is set — same rule as result_date (G2). */}
              {item.resultUrl && item.verifiedAt && (
                <a href={item.resultUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors">
                  {isExam ? "Check Result →" : "View Merit List →"}
                </a>
              )}
              {item.officialNotificationUrl && (
                <a href={item.officialNotificationUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded border border-border px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                  Official Notification
                </a>
              )}
              {isExam && item.admitCardUrl && (
                <a href={item.admitCardUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded border border-purple-200 px-4 py-2 text-sm font-medium text-purple-700 hover:bg-purple-50 transition-colors">
                  Download Admit Card
                </a>
              )}
              {!isExam && item.meritListUrl && (
                <a href={item.meritListUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded border border-teal-200 px-4 py-2 text-sm font-medium text-teal-700 hover:bg-teal-50 transition-colors">
                  Download Merit List
                </a>
              )}
            </div>
          </div>
          )}

          {/* Description/Content */}
          {item.description && (
            <div className="bg-card border border-border rounded-lg overflow-hidden mb-6">
              <div className="bg-gray-50 px-4 py-2 border-b border-border">
                <h2 className="font-heading font-semibold text-sm text-gray-800">Details</h2>
              </div>
              <div
                className="p-4 prose prose-sm max-w-none text-gray-700"
                dangerouslySetInnerHTML={{ __html: item.description }}
              />
            </div>
          )}

          {/* Walk-in details for direct */}
          {!isExam && (item.walkInDate || item.walkInVenue || item.joiningDetails) && (
            <div className="bg-card border border-border rounded-lg overflow-hidden mb-6">
              <div className="bg-gray-50 px-4 py-2 border-b border-border">
                <h2 className="font-heading font-semibold text-sm text-gray-800">Walk-In / Joining Details</h2>
              </div>
              <div className="p-4 text-sm space-y-2">
                {item.walkInDate && <p><strong>Walk-In Date:</strong> {new Date(item.walkInDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</p>}
                {item.walkInVenue && <p><strong>Venue:</strong> {item.walkInVenue}</p>}
                {item.joiningDetails && <p><strong>Joining:</strong> {item.joiningDetails}</p>}
              </div>
            </div>
          )}

          {/* O1 (owner batch 12): crawlable links onward. Plain <a href> anchors, no page
              created and no canonical/sitemap/title touched — see the component's header. */}
          <MoreVacancies items={related ?? []} />
        </div>

        <aside className="flex flex-col gap-4">
          <AdSlot position="detail-sidebar" size="300x250" />
          <div className="bg-card border border-border rounded p-4">
            <h2 className="font-heading font-semibold text-sm text-gray-800 mb-3 uppercase tracking-wide">Related</h2>
            <ul className="space-y-1.5 text-sm">
              {item.state && item.state !== "all-india" && (
                <li><Link href={`/sarkari-naukri/state/${item.state}`} className="text-gray-700 hover:text-primary hover:underline capitalize">More jobs in {item.state.replace(/-/g, " ")}</Link></li>
              )}
              {item.category && (
                <li><Link href={`/sarkari-naukri/${item.category}`} className="text-gray-700 hover:text-primary hover:underline">More {sarkariCategoryLabel(item.category)}</Link></li>
              )}
              <li><Link href="/sarkari-naukri" className="text-gray-700 hover:text-primary hover:underline">All Government Jobs</Link></li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
