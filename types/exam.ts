export type Pillar =
  | "government-exam"
  | "govt-vacancy"
  | "entrance-exam"
  | "board-exam"
  | "university-exam"
  | "news"
  // Legacy aliases — kept for backward compat with existing comparisons throughout the codebase
  | "sarkari-naukri"
  | "sarkari-bharti"
  | "board-university"
  | "government-jobs";

/** Extended pillar type — same as Pillar (legacy aliases included inline) */
export type ExtendedPillar = Pillar;

export type ContentType =
  | "notification"
  | "application"
  | "admit-card"
  | "date-sheet"
  | "syllabus"
  | "answer-key"
  | "result"
  | "cutoff"
  | "previous-papers"
  | "mock-test"
  | "study-material"
  | "books"
  // Virtual tabs — served by content modules, no content_post row required
  | "about"
  | "faqs"
  | "news";

export type ExamStatus =
  | "upcoming"
  | "active"
  | "registration-open"
  | "registration-closed"
  | "result-declared"
  | "result-awaited"
  | "completed"
  | "ongoing"
  | "notified"
  | "admit-card-out"
  | "dates-awaited"
  | "postponed"
  | "cancelled";

export type ExamEntity = {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  pillar: Pillar;
  region: string | null;  // state-page routing key → regions.slug (all-india = national)
  category: string;       // categories.slug — the URL routing authority for the record
  categoryName: string;   // categories.name — the breadcrumb display label, VERBATIM (may contain "&")
  subcategory: string;
  entityType: "exam" | "board" | "university-admission" | "recruitment" | "university-exam";
  conductingBody: string;
  /** exams.cycle_frequency, VERBATIM ('annual' | 'biannual' | 'irregular').
   *  Read only to state the frequency honestly in the Quick information card;
   *  absent/unknown → the fact row is omitted, never guessed. */
  cycleFrequency?: string;
  officialWebsite: string;
  status: ExamStatus;

  /**
   * Editor verification (S3.2). The exams table carries is_verified /
   * verified_at / verified_by; verified_by is a uuid and is deliberately NOT
   * mapped — it folds into the `verified` boolean only, so a personal id can
   * never reach the page (D6 decision 3: the public line names the team, never
   * a person). A record is verified only with ALL THREE — flag, date, verifier.
   * Until the CMS verify control stamps one, every exam resolves to the honest
   * "not yet verified" line (lib/exam/detailView.getExamVerification).
   */
  verified?: boolean;
  verifiedAt?: string | null;

  /** Year LABEL of the current edition (from current_edition_id → exam_editions.year).
   *  This is the year the MAIN exam page represents — used for the title/H1 year so it
   *  reflects the current cycle, NOT the calendar year (getCurrentYear). A label, never a
   *  lifecycle signal. undefined when no current edition is loaded. */
  currentEditionYear?: number;

  // Content availability flags
  hasAdmitCard: boolean;
  hasResult: boolean;
  hasAnswerKey: boolean;
  hasSyllabus: boolean;
  hasDateSheet: boolean;
  hasMockTest: boolean;
  hasPreviousPapers: boolean;
  hasStudyMaterial: boolean;
  hasApplication: boolean;
  hasNotification: boolean;
  hasCutoff: boolean;

  /** True when exam_syllabus_subjects has >=1 row for this exam — the SAME signal the
   *  /syllabus route gate (contentTypeAvailable → hasStructuredSyllabus) uses. Populated
   *  by the list mappers via a batch query so listing components can gate the syllabus
   *  action link on real page existence without a per-row async read. Undefined when a
   *  caller didn't batch it (treated as "unknown" → syllabus link withheld, never a 404). */
  hasStructuredSyllabus?: boolean;

  dates: {
    label: string;
    date: string;
    isUrgent: boolean;
    /** Date lifecycle state — added in Step 2 type backfill.
     *  confirmed = officially announced (from source PDF/notification)
     *  expected  = tentative / not yet officially announced
     *  tba       = to be announced (no date value yet)
     *  postponed = previously confirmed, now delayed
     *  cancelled = this specific event is cancelled
     *  Absent on pre-backfill rows — treat as 'confirmed'.
     */
    state?: "confirmed" | "expected" | "tba" | "postponed" | "cancelled";
    /** Machine-readable event type — see type vocabulary in CMS_REDESIGN.md */
    type?: string;
    /** Stage label for multi-stage exams (e.g. "Prelims", "Tier I") */
    stage_label?: string;
    /** Has a human verified this date against the official source? */
    verified?: boolean;
    /** Display-only caveat shown beside the date (e.g. "To be announced on the
     *  UKSSSC portal after the exam"). Never influences derived status. Lets an
     *  editor with no firm date, or a caveat, say so without writing prose into
     *  the date field. */
    note?: string;
    /** FX3 C1/C2 — time with dates. All optional, written by the CMS as JSONB
     *  keys. end_date makes the event a range; start_time/end_time are HH:MM 24h
     *  in IST; time_text is free text (e.g. "afternoon") shown when no clock time
     *  is known. Derived status stays date-based (that change is S3/E1). */
    end_date?: string;
    start_time?: string;
    end_time?: string;
    time_text?: string;
  }[];

  eligibility?: {
    age: string;
    qualification: string;
    nationality: string;
  };

  vacancy?: number;
  syllabusWeightageType?: "marks" | "questions" | "percent" | null;

  applicationFee?: {
    general: number;
    obc: number;
    sc: number;
    st: number;
    ews?: number;
    pwd?: number;
  };

  selectionProcess?: string[];
  academicYear?: string;
  semester?: string;
  admissionTo?: string;

  tags: string[];
  lastUpdated: string;
  /** Current edition's updated_at / updated_by — used by the D2 "Last Updated"
   *  rule (lib/exam/lastUpdated.ts). updated_by 'system' (the seed) or null is
   *  NOT a human edit, so it never drives the line. `exams.updated_at` (the
   *  lastUpdated field above) is trigger-stamped and is NOT trusted for display. */
  editionUpdatedAt?: string | null;
  editionUpdatedBy?: string | null;
  isFeatured: boolean;
  searchKeywords: string[];

  // SEO
  seoTitle?: string;
  seoDescription?: string;
  faqs?: { question: string; answer: string }[];

  // Content modules from exam_editions.content_modules (overview, eligibility, application-process, etc.)
  contentModules?: Record<string, unknown>;

  // Derived confirmed dates from the exam_derived_status VIEW (admit_card / result).
  // null unless a CONFIRMED timeline row supplies them. Read-only projection; the
  // Admit Card / Result renderers will read these instead of the module's own date.
  admitCardDate?: string | null;
  resultDate?: string | null;
};

export type ContentPost = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  examEntityId: string;
  examEntityName: string;
  pillar: Pillar;
  contentType: ContentType;

  quickLinks: {
    label: string;
    url: string;
    isPDF: boolean;
    isOfficial: boolean;
  }[];

  importantDates?: {
    label: string;
    date: string;
    isUrgent: boolean;
  }[];

  /** Structured per-content-type fields — keyed by field name */
  contentTypeData?: Record<string, unknown>;

  /** Attachments: PDFs, images, external URLs stored on external hosting */
  attachmentUrls?: {
    label: string;
    url: string;
    type: "pdf" | "image" | "external";
    isOfficial: boolean;
  }[];

  publishedAt: string;
  updatedAt: string;
  author?: string;
  status: "draft" | "published";
  featuredImage: string;
  tags: string[];
  isFeatured: boolean;

  seoTitle: string;
  seoDescription: string;
  faqs?: { question: string; answer: string }[];

  /**
   * D-P2 / 4b — the per-exam Updates lifecycle carried by content_posts. All
   * OPTIONAL: a generic news/blog post has none of these, and the reader never
   * shows a chip for an absent field. Mirrors the CMS write side
   * (src/services/examUpdatesService.ts) and the content_posts columns added in
   * migration 20261013125113.
   *   kind        — announcement lifecycle (null on a plain post).
   *   supersedesId— this update replaces the referenced one (chain edge).
   *   verifiedBy  — an editor confirmed it against the official notice; a verified
   *                 update is exactly one where this is non-null (no separate flag).
   *   displayOrder/reader order; expiresAt — a dated announcement that has passed.
   */
  kind?: "provisional" | "final" | "revised" | "corrigendum" | "withdrawn" | null;
  supersedesId?: string | null;
  verifiedBy?: string | null;
  displayOrder?: number;
  expiresAt?: string | null;
  /** Pinned by an editor - reader-side pinned-first order, capped at 3 per section. */
  isPinned?: boolean;
  /** Joined exam identity (embedded select) so ticker/home cells link to the exam page. */
  examSlug?: string | null;
  examCategorySlug?: string | null;
  examPillar?: string | null;
  /** Batch 15 public bulletin fields, stored on a news content_post. */
  section?: string | null;
  sourceLink?: string | null;
  bulletinKind?: "alert" | "result" | "admit-card" | "correction" | null;
  bulletinDate?: string | null;
  relatedVacancySlug?: string | null;
  linkedVerified?: boolean | null;
};
