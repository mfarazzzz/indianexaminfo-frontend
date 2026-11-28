import type { ExamEntity } from "@/types/exam";

export type ExamGroupTab = { label: string; slug: string | null };

/**
 * The homepage tabs can only ever show four rows. Build those four-row groups
 * on the server so the client boundary does not serialize every exam in a
 * pillar merely to discard all but four after a tab click.
 */
export function buildExamGroups(
  exams: ExamEntity[],
  tabs: ExamGroupTab[],
  limit = 4,
): Record<string, ExamEntity[]> {
  const groups: Record<string, ExamEntity[]> = {};
  for (const tab of tabs) {
    const filtered = tab.slug ? exams.filter((exam) => exam.category === tab.slug) : exams;
    groups[tab.slug ?? "all"] = filtered.slice(0, limit);
  }
  return groups;
}
