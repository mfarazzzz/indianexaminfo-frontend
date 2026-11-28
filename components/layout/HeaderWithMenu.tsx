/**
 * HeaderWithMenu.tsx — Server component that resolves navigation data
 * and passes it to the client-side HeaderMegaNav.
 *
 * Initial HTML carries only the five pillar links. The full mega-menu trees are
 * fetched from /api/navigation on first open, so every page does not serialize
 * hundreds of taxonomy nodes into its RSC payload.
 */
import Link from "next/link";
import { HeaderMegaNav } from "@/components/navigation/HeaderMegaNav";
import { STATIC_QUICK_ACCESS } from "@/lib/navigation/static-data";
import { getNavigationPillarSummaries } from "@/services/navigationService";

export function HeaderWithMenu() {
  const pillars = getNavigationPillarSummaries();

  return (
    <>
      {/* Main Header — z-[60] keeps the logo and nav triggers above the z-50 panel */}
      <header className="sticky top-0 z-[60] bg-white border-b border-gray-200/80 shadow-sm">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center h-14 gap-6">
            {/* Logo. Batch 16 raises the phone hit area from 44 to 48 px without
                changing the 36 px icon or the header's 56 px height. */}
            <Link href="/" className="relative shrink-0 flex items-center gap-2.5 after:absolute after:content-[''] after:[inset:-6px]" prefetch={false}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icon.svg" alt="IndianExamInfo" width={36} height={36} className="w-9 h-9" />
              <span className="font-heading font-bold text-primary text-lg hidden sm:block tracking-tight">
                IndianExamInfo
              </span>
            </Link>

            {/* Navigation (client component). STATIC_QUICK_ACCESS is still passed for the
                mobile mega-menu's "Quick Links" row inside HeaderMegaNav. */}
            <HeaderMegaNav pillars={pillars} quickAccessItems={STATIC_QUICK_ACCESS} />
          </div>
        </div>
      </header>
    </>
  );
}
