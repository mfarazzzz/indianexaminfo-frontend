import type { Metadata } from "next";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { buildExamMetadata } from "@/lib/seo/metadata";
import { GLOBAL_SHORT_TAIL } from "@/lib/seo/keywords";
import { siteConfig } from "@/config/site";
import { getPageBySlug } from "@/services/pageService";
import { safeHtml } from "@/lib/sanitize";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPageBySlug("disclaimer");
  return buildExamMetadata({
    pageType: "static",
    title: page?.metaTitle ?? "Disclaimer",   // K2: the template adds the brand suffix
    description: page?.metaDescription ?? "IndianExamInfo disclaimer. We are not affiliated with any government body. Information is for guidance only — always verify from official sources.",
    keywords: ["indianexaminfo disclaimer", "not affiliated government", ...GLOBAL_SHORT_TAIL.slice(0, 3)],
    canonicalUrl: `${siteConfig.url}/disclaimer`,
  });
}

export default async function DisclaimerPage() {
  const page = await getPageBySlug("disclaimer");
  const hasHindiContent = /[ऀ-ॿ]/.test(page?.content ?? "");

  return (
    <div className="container mx-auto px-4 py-6 max-w-3xl">
      <Breadcrumb items={[{ name: "Disclaimer", href: "/disclaimer" }]} />
      <h1 className="font-heading font-bold text-2xl text-gray-900 mt-4 mb-2">
        {page?.title ?? "Disclaimer"}
      </h1>
      <p className="text-xs text-gray-400 mb-6">Last updated: June 1, 2025</p>

      <div className="bg-yellow-50 border border-yellow-200 rounded p-4 mb-6">
        <p className="text-sm font-semibold text-yellow-800">
          IndianExamInfo is NOT affiliated with UPSC, SSC, IBPS, NTA, CBSE, or any government body. Always verify information from official websites.
          <span lang="hi" className="mt-1 block font-normal">IndianExamInfo UPSC, SSC, IBPS, NTA, CBSE या किसी सरकारी संस्था से संबद्ध नहीं है। जानकारी हमेशा आधिकारिक वेबसाइट से जाँचें।</span>
        </p>
      </div>

      {page?.content ? (
        <div
          className="prose prose-gray max-w-none text-sm text-gray-700 leading-relaxed"
          {...safeHtml(page.content)}
        />
      ) : (
        <div className="space-y-5 text-sm text-gray-700 leading-relaxed">
          <section>
            <h2 className="font-heading font-bold text-base text-gray-900 mb-2">1. Information Accuracy</h2>
            <p>IndianExamInfo strives to provide accurate and up-to-date information. However, exam dates, eligibility criteria, vacancies and other details may change without notice. We strongly recommend verifying all information from the official website of the respective exam conducting body before taking any action.</p>
          </section>

          <section>
            <h2 className="font-heading font-bold text-base text-gray-900 mb-2">2. No Official Affiliation</h2>
            <p>IndianExamInfo ({siteConfig.organization.name}) is an independent information portal and is NOT affiliated with, endorsed by, or associated with UPSC, SSC, IBPS, SBI, NTA, CBSE, UPMSP, or any other government organization, university, or exam authority.</p>
          </section>

          <section>
            <h2 className="font-heading font-bold text-base text-gray-900 mb-2">3. No Liability</h2>
            <p>We shall not be held liable for any loss, damage, or inconvenience arising from the use of information on this website. Users accessing and using information on IndianExamInfo do so at their own risk.</p>
          </section>

          <section>
            <h2 className="font-heading font-bold text-base text-gray-900 mb-2">4. External Links</h2>
            <p>Our website contains links to official government and exam body websites. We are not responsible for the content, accuracy, or availability of these external websites.</p>
          </section>

          <section>
            <h2 className="font-heading font-bold text-base text-gray-900 mb-2">5. Copyright</h2>
            <p>All original content on IndianExamInfo is the intellectual property of {siteConfig.organization.name}. Exam notifications, syllabi and other official documents remain the property of their respective government bodies.</p>
          </section>
        </div>
      )}

      {!hasHindiContent && (
        <section lang="hi" className="mt-6 space-y-3 text-sm text-gray-700 leading-relaxed">
          <h2 className="font-heading font-bold text-base text-gray-900 mb-2">हिंदी में जानकारी</h2>
          <p>IndianExamInfo सटीक और नवीन जानकारी देने का प्रयास करता है, लेकिन परीक्षा की तारीखें, पात्रता, रिक्तियाँ और अन्य विवरण बिना सूचना के बदल सकते हैं। कोई कार्रवाई करने से पहले संबंधित परीक्षा आयोजक संस्था की आधिकारिक वेबसाइट से जानकारी जाँचें।</p>
          <p>IndianExamInfo एक स्वतंत्र सूचना पोर्टल है। यह किसी सरकारी संस्था, विश्वविद्यालय या परीक्षा आयोजक संस्था से संबद्ध, समर्थित या जुड़ा हुआ नहीं है। यह एक सरकारी वेबसाइट नहीं है।</p>
          <p>इस वेबसाइट की जानकारी के उपयोग से होने वाले किसी नुकसान या असुविधा के लिए उपयोगकर्ता स्वयं ज़िम्मेदार है। बाहरी सरकारी और परीक्षा वेबसाइटों की सामग्री, सटीकता या उपलब्धता हमारे नियंत्रण में नहीं है। IndianExamInfo की मूल सामग्री का कॉपीराइट संबंधित प्रकाशक के पास है; आधिकारिक अधिसूचनाएँ और सिलेबस अपनी संबंधित सरकारी संस्थाओं की संपत्ति बने रहते हैं।</p>
        </section>
      )}
    </div>
  );
}
