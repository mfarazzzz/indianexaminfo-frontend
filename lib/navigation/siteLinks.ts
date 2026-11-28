export interface SiteLink {
  label: string;
  href: string;
}

/** Canonical destinations shared by header and footer. */
export const SITE_LINKS = {
  pillars: {
    governmentJobs: { label: "Sarkari Naukri", href: "/sarkari-naukri" },
    admissions: { label: "Admissions", href: "/admission" },
    boardExams: { label: "Board Exams", href: "/board-exam" },
    university: { label: "University", href: "/university-exam" },
    news: { label: "News", href: "/news" },
  },
  footer: {
    governmentJobs: { label: "Government Jobs", href: "/sarkari-naukri" },
    sscJobs: { label: "SSC Jobs", href: "/sarkari-naukri/ssc" },
    bankingJobs: { label: "Banking Jobs", href: "/sarkari-naukri/banking" },
    railwayJobs: { label: "Railway Jobs", href: "/sarkari-naukri/railways" },
    defenceJobs: { label: "Defence Jobs", href: "/sarkari-naukri/defence" },
    stateJobs: { label: "State Jobs", href: "/sarkari-naukri/bharti" },
    allGovtJobs: { label: "All Govt Jobs", href: "/sarkari-naukri" },
    jeeMain: { label: "JEE Main", href: "/admission/engineering/jee-main" },
    neetUg: { label: "NEET UG", href: "/admission/medical/neet-ug" },
    cat: { label: "CAT", href: "/admission/management/cat" },
    cbseClass12: { label: "CBSE Class 12", href: "/board-exam/state/cbse/cbse-class-12" },
    upBoard: { label: "UP Board", href: "/board-exam/state/up-board" },
    ignou: { label: "IGNOU", href: "/university-exam/open-university/ignou-exam" },
    admitCard: { label: "Admit Card", href: "/admit-card" },
    results: { label: "Results", href: "/results" },
    syllabus: { label: "Syllabus", href: "/syllabus" },
    previousPapers: { label: "Previous Papers", href: "/previous-papers" },
    mockTests: { label: "Mock Tests", href: "/mock-test" },
    studyMaterial: { label: "Study Material", href: "/study-material" },
    about: { label: "About Us", href: "/about" },
    contact: { label: "Contact", href: "/contact" },
    privacy: { label: "Privacy Policy", href: "/privacy-policy" },
    disclaimer: { label: "Disclaimer", href: "/disclaimer" },
    blog: { label: "Blog", href: "/blog" },
  },
  navigation: {
    upscCse: { label: "UPSC CSE", href: "/sarkari-naukri/upsc/upsc-cse" },
    upscNda: { label: "UPSC NDA", href: "/sarkari-naukri/defence/nda-exam" },
    upscCds: { label: "UPSC CDS", href: "/sarkari-naukri/defence/cds-exam" },
    sscCgl: { label: "SSC CGL", href: "/sarkari-naukri/ssc/ssc-cgl" },
    ibpsPo: { label: "IBPS PO", href: "/sarkari-naukri/banking/ibps-po" },
    agniveerArmy: { label: "Agniveer Army", href: "/sarkari-naukri/defence/indian-army-agniveer" },
    stateGovernmentJobs: { label: "State Government Jobs", href: "/sarkari-naukri/bharti" },
    management: { label: "MBA", href: "/admission/management" },
    mat: { label: "MAT", href: "/admission/management/mat" },
    xat: { label: "XAT", href: "/admission/management/xat" },
    cmat: { label: "CMAT", href: "/admission/management/cmat" },
    lsatIndia: { label: "LSAT India", href: "/admission/law/lsat-india" },
    bhuUet: { label: "BHU UET", href: "/admission/university-entrance/bhu-uet" },
    aiims: { label: "AIIMS", href: "/admission/medical/aiims-nursing" },
    jipmer: { label: "JIPMER", href: "/search?q=JIPMER" },
    ignouResult: { label: "IGNOU Result", href: "/university-exam/open-university/ignou-exam" },
    ignouAdmission: { label: "IGNOU Admission", href: "/university-exam/open-university/ignou-exam" },
    ignouDateSheet: { label: "IGNOU Date Sheet", href: "/university-exam/open-university/ignou-exam" },
    centralUniversity: { label: "Central University", href: "/university-exam" },
    stateUniversity: { label: "State University", href: "/university-exam" },
    mjpru: { label: "MJPRU", href: "/university-exam/state-university/mjpru" },
    cbse: { label: "CBSE", href: "/board-exam/state/cbse" },
    cbseClass10: { label: "CBSE Class 10", href: "/board-exam/state/cbse/cbse-class-10" },
    cbseClass10Result: { label: "CBSE 10th Result", href: "/board-exam/state/cbse/cbse-class-10" },
    cbseClass12Result: { label: "CBSE 12th Result", href: "/board-exam/state/cbse/cbse-class-12" },
    cbseDateSheet: { label: "CBSE Date Sheet", href: "/board-exam/state/cbse/cbse-class-12" },
    upBoardClass10: { label: "UP Board Class 10", href: "/board-exam/state/up-board/up-board-class-10" },
    upBoardClass12: { label: "UP Board Class 12", href: "/board-exam/state/up-board/up-board-class-12" },
    upBoardResult: { label: "UP Board Result", href: "/board-exam/state/up-board/up-board-class-12" },
    biharBoard: { label: "Bihar Board", href: "/board-exam/state/bihar-board" },
    mpBoard: { label: "MP Board", href: "/board-exam/state/mp-board" },
    haryanaBoard: { label: "Haryana Board", href: "/board-exam/state/haryana-board" },
    rajasthanBoard: { label: "Rajasthan Board", href: "/board-exam/state/rajasthan-board" },
  },
} as const satisfies Record<string, Record<string, SiteLink>>;

const normalizeLabel = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const normalizeHref = (href: string) => href.replace(/\/+$/, "") || "/";

const byLabel = new Map<string, SiteLink>();
const byHref = new Map<string, SiteLink>();
const LEGACY_BOARD_LINKS: Record<string, string> = {
  "/board-exam/bihar-board": SITE_LINKS.navigation.biharBoard.href,
  "/board-exam/mp-board": SITE_LINKS.navigation.mpBoard.href,
  "/board-exam/haryana-board": SITE_LINKS.navigation.haryanaBoard.href,
  "/board-exam/rajasthan-board": SITE_LINKS.navigation.rajasthanBoard.href,
};
for (const link of Object.values(SITE_LINKS)) {
  for (const item of Object.values(link)) {
    byLabel.set(normalizeLabel(item.label), item);
    byHref.set(normalizeHref(item.href), item);
  }
}

/**
 * Resolve a CMS/footer label or URL through the same authority the header uses.
 * Unknown CMS-only destinations are preserved; known shared destinations cannot
 * drift back to an old URL.
 */
export function resolveSiteHref(label: string, href: string | null | undefined): string {
  if (!href || /^(?:https?:|mailto:|tel:)/i.test(href)) return href ?? "#";
  const known = byLabel.get(normalizeLabel(label)) ?? byHref.get(normalizeHref(href));
  if (known) return known.href;
  const legacyHref = href
    .replace(/^\/government-exam(?=\/|$)/, "/sarkari-naukri")
    .replace(/^\/govt-vacancy(?=\/|$)/, "/sarkari-naukri")
    .replace(/^\/sarkari-naukri\/railway(?=\/|$)/, "/sarkari-naukri/railways")
    .replace(/^\/sarkari-naukri\/defence\/agniveer-army\/?$/, SITE_LINKS.navigation.agniveerArmy.href)
    .replace(/^\/sarkari-naukri\/upsc\/upsc-nda\/?$/, SITE_LINKS.navigation.upscNda.href)
    .replace(/^\/sarkari-naukri\/upsc\/upsc-cds\/?$/, SITE_LINKS.navigation.upscCds.href)
    .replace(/^\/sarkari-naukri\/state-government-jobs\/?$/, SITE_LINKS.navigation.stateGovernmentJobs.href)
    .replace(/^\/admission\/mba(?=\/|$)/, "/admission/management")
    .replace(/^\/admission\/medical\/aiims\/?$/, SITE_LINKS.navigation.aiims.href)
    .replace(/^\/admission\/medical\/jipmer\/?$/, SITE_LINKS.navigation.jipmer.href)
    .replace(/^\/admission\/law\/lsat\/?$/, SITE_LINKS.navigation.lsatIndia.href)
    .replace(/^\/admission\/agriculture\/bhu-uet\/?$/, SITE_LINKS.navigation.bhuUet.href)
    .replace(/^\/university-exam\/open-university\/ignou-exam\/(?:result|application|date-sheet)\/?$/, SITE_LINKS.footer.ignou.href)
    .replace(/^\/university-exam\/central-university\/?$/, SITE_LINKS.navigation.centralUniversity.href)
    .replace(/^\/board-exam\/cbse\/?$/, SITE_LINKS.navigation.cbse.href)
    .replace(/^\/board-exam\/cbse\/cbse-class-10\/?$/, SITE_LINKS.navigation.cbseClass10.href)
    .replace(/^\/board-exam\/cbse\/cbse-class-12\/?$/, SITE_LINKS.footer.cbseClass12.href)
    .replace(/^\/board-exam\/cbse\/cbse-class-10\/result\/?$/, SITE_LINKS.navigation.cbseClass10Result.href)
    .replace(/^\/board-exam\/cbse\/cbse-class-12\/result\/?$/, SITE_LINKS.navigation.cbseClass12Result.href)
    .replace(/^\/board-exam\/cbse\/cbse-class-10\/date-sheet\/?$/, SITE_LINKS.navigation.cbseDateSheet.href)
    .replace(/^\/board-exam\/cbse\/class-12\/?$/, SITE_LINKS.footer.cbseClass12.href)
    .replace(/^\/board-exam\/cbse\/cbse-date-sheet\/?$/, SITE_LINKS.navigation.cbseDateSheet.href)
    .replace(/^\/board-exam\/up-board\/up-board-12th-result\/?$/, SITE_LINKS.navigation.upBoardResult.href)
    .replace(/^\/board-exam\/university\/ignou\/?$/, SITE_LINKS.footer.ignou.href)
    .replace(/^\/board-exam\/up-board\/?$/, SITE_LINKS.footer.upBoard.href)
    .replace(/^\/board-exam\/(bihar-board|mp-board|haryana-board|rajasthan-board)\/?$/, (path) =>
      LEGACY_BOARD_LINKS[normalizeHref(path)] ?? path,
    );
  return byHref.get(normalizeHref(legacyHref))?.href ?? href;
}
