import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { buildExamMetadata } from "@/lib/seo/metadata";
import { siteConfig } from "@/config/site";
import { getPublishedBulletins } from "@/services/contentPostService";
import { getExamEntityHref } from "@/lib/exam/actionLinks";
import { formatDate } from "@/lib/utils";
import type { ContentPost } from "@/types/exam";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const hasContent = (await getPublishedBulletins(1)).length > 0;
  return {
    ...buildExamMetadata({
      pageType: "hub",
      title: "Latest Bulletins — Results, Admit Cards and Corrections",
      description: "Dated official updates for exam results, admit cards, alerts and corrections.",
      canonicalUrl: `${siteConfig.url}/bulletins`,
    }),
    ...(hasContent ? {} : { robots: { index: false, follow: false } }),
  };
}

function hrefFor(post: ContentPost): string {
  if (post.examSlug && post.examPillar) return getExamEntityHref({ pillar: post.examPillar, category: post.examCategorySlug ?? "", slug: post.examSlug });
  if (post.relatedVacancySlug) return `/sarkari-naukri/${post.relatedVacancySlug}`;
  return post.sourceLink || "/bulletins";
}

export default async function BulletinsPage() {
  const posts = await getPublishedBulletins(50);
  return (
    <div className="container mx-auto px-4 py-4">
      <Breadcrumb items={[{ name: "Latest bulletins", href: "/bulletins" }]} />
      <header className="max-w-4xl mx-auto mb-5">
        <h1 className="font-heading font-bold text-2xl text-gray-900">Latest Bulletins / ताज़ा सूचनाएँ</h1>
        <p className="mt-2 text-sm text-gray-600">Dated alerts, results, admit cards and corrections. Always confirm details on the linked official source.</p>
      </header>
      {posts.length === 0 ? (
        <p className="max-w-4xl mx-auto rounded border border-slate-200 bg-white p-4 text-sm text-slate-600">No bulletin has been published yet.</p>
      ) : (
        <ol className="max-w-4xl mx-auto space-y-3">
          {posts.map((post) => (
            <li key={post.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <time>{formatDate(post.bulletinDate || post.publishedAt || post.updatedAt)}</time>
                {post.bulletinKind && <span className="rounded bg-slate-100 px-2 py-0.5 capitalize">{post.bulletinKind}</span>}
                {post.linkedVerified === false && <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900">Linked item not yet verified</span>}
                {post.linkedVerified === true && <span className="rounded bg-green-100 px-2 py-0.5 text-green-900">Linked item verified</span>}
              </div>
              <h2 className="mt-2 text-lg font-semibold text-gray-900">{post.title}</h2>
              <p className="mt-1 text-sm text-slate-700">{post.excerpt}</p>
              <Link href={hrefFor(post)} prefetch={false} className="mt-3 inline-block text-sm font-medium text-blue-700 hover:underline">
                {post.sourceLink && !post.examSlug && !post.relatedVacancySlug ? "Open official source" : "Open related page"}
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
