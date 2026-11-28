import Link from "next/link";
import { pillarToUrlSegment } from "@/lib/exam/pillarUrl";

const categories = [
  {
    title: "Sarkari Naukri",
    href: "/sarkari-naukri",
    description: "Government jobs and recruitment",
    action: "Explore jobs",
    accent: "border-t-primary text-primary",
  },
  {
    title: "Admissions",
    href: `/${pillarToUrlSegment("entrance-exam")}`,
    description: "Engineering, medical, MBA, law and more",
    action: "Explore admissions",
    accent: "border-t-amber-500 text-amber-700",
  },
  {
    title: "Board exams",
    href: "/board-exam",
    description: "Class 10 and 12 dates, results and admit cards",
    action: "Explore boards",
    accent: "border-t-success text-success",
  },
  {
    title: "Universities",
    href: "/university-exam",
    description: "Semester exams, results and degree updates",
    action: "Explore universities",
    accent: "border-t-editorial text-editorial",
  },
] as const;

/** Compact category gateway: two rows on a phone, one row on desktop. */
export function AudienceGateway() {
  return (
    <nav
      className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      aria-label="Choose your exam category"
    >
      {categories.map((category) => (
        <Link
          key={category.href}
          href={category.href}
          prefetch={false}
          className={`flex min-h-[96px] flex-col rounded-lg border border-border border-t-2 bg-white p-3 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:p-4 ${category.accent}`}
        >
          <h3 className="font-heading font-bold text-sm text-gray-900 leading-tight sm:text-base">{category.title}</h3>
          <p className="mt-1 hidden text-xs text-gray-500 leading-relaxed sm:block">{category.description}</p>
          <span className={`mt-auto pt-2 text-xs font-semibold ${category.accent.split(" ")[1]}`}>{category.action} →</span>
        </Link>
      ))}
    </nav>
  );
}
