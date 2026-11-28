import Link from "next/link";
import { siteConfig } from "@/config/site";
import { getMenuBySlug, buildColumns } from "@/services/menuService";
import type { MenuItem } from "@/services/menuService";
import { filterHubLinks, isHubHref, resolveHubPresence } from "@/lib/hubs/contentHubs";
import { resolveSiteHref, SITE_LINKS } from "@/lib/navigation/siteLinks";

/**
 * CMS-driven footer. Reads from `footer-nav` menu.
 * Falls back to minimal footer if DB is unavailable.
 * 4-column layout with heading groups.
 */
export async function Footer() {
  const year = new Date().getFullYear();
  const footerMenu = await getMenuBySlug("footer-nav");

  // Flatten one level for column building
  const allItems: MenuItem[] = [];
  if (footerMenu) {
    for (const item of footerMenu.items) {
      allItems.push(item);
      if (item.children) {
        for (const child of item.children) {
          allItems.push(child);
        }
      }
    }
  }

  const columns = footerMenu ? buildColumns(allItems).map((col) => ({
    ...col,
    items: col.items.map((item) => ({ ...item, url: resolveSiteHref(item.label, item.url) })),
  })) : [];

  // CMS-driven columns follow the ONE rule too (lib/hubs/contentHubs): hub links
  // inside the footer-nav menu are dropped while the hub has 0 records and
  // reappear automatically once it gains content. A column left with no links
  // at all is dropped rather than rendered as a bare heading.
  const anyHubLinks = columns.some((col) => col.items.some((i) => isHubHref(i.url)));
  const hubPresence = anyHubLinks ? await resolveHubPresence() : {};
  const visibleColumns = anyHubLinks
    ? columns
        .map((col) => ({ ...col, items: col.items.filter((i) => !isHubHref(i.url) || hubPresence[i.url!]) }))
        .filter((col) => col.items.length > 0)
    : columns;

  // Fallback Quick Links (used only when the CMS footer menu is absent). Hub
  // entries are gated by the one rule (lib/hubs/contentHubs): an empty hub is
  // dropped here too and reappears automatically once populated.
  const fallbackQuickLinks = await filterHubLinks([
    { label: "Government Jobs", href: SITE_LINKS.footer.governmentJobs.href },
    { label: "Admissions", href: SITE_LINKS.pillars.admissions.href },
    { label: "Board Results", href: SITE_LINKS.pillars.boardExams.href },
    { label: "Admit Card", href: SITE_LINKS.footer.admitCard.href },
    { label: "Results", href: SITE_LINKS.footer.results.href },
  ]);

  return (
    <footer className="bg-primary text-white mt-12">
      <div className="container mx-auto px-4 py-10">
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-8">

          {/* Col 1: About + social — always present */}
          <div className="col-span-2 sm:col-span-1">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 bg-white/20 rounded flex items-center justify-center">
                <span className="text-white font-heading font-bold text-sm">IE</span>
              </div>
              <span className="font-heading font-bold text-white text-base">IndianExamInfo</span>
            </div>
            <p className="text-xs text-white/60 leading-relaxed mb-4">
              Government jobs, entrance exams, board results and university updates.
            </p>
            <div className="flex gap-4 flex-wrap">
              {[
                { href: siteConfig.facebookPage, label: "Facebook", icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg> },
                { href: siteConfig.whatsappChannel, label: "WhatsApp", icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg> },
                { href: siteConfig.telegramChannel, label: "Telegram", icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg> },
                { href: siteConfig.youtubeChannel, label: "YouTube", icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg> },
              ].map((s) => (
                <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer"
                  aria-label={s.label}
                  /* Batch 16: the disc stays 32x32; the 48 px hit area fits inside
                     gap-4, so neighbouring targets never overlap. */
                  className="relative flex items-center justify-center w-8 h-8 rounded-full text-white/60 hover:text-white bg-white/10 hover:bg-white/20 transition-colors after:absolute after:content-[''] after:[inset:-8px]"
                  title={s.label}>
                  {s.icon}
                </a>
              ))}
            </div>
          </div>

          {/* CMS-driven columns */}
          {visibleColumns.map((col) => (
            <div key={col.heading.id}>
              <h3 className="font-heading font-semibold text-white text-xs uppercase tracking-wider mb-3">
                {col.heading.label}
              </h3>
              <ul className="space-y-7">
                {col.items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.url ?? "#"}
                      className="relative flex min-h-4 min-w-11 items-center after:absolute after:content-[''] after:[inset:-14px_0] text-xs text-white/60 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* Fallback if no CMS columns */}
          {visibleColumns.length === 0 && (
            <>
              <div>
                <h3 className="font-heading font-semibold text-white text-xs uppercase tracking-wider mb-3">Quick Links</h3>
                <ul className="space-y-7">
                  {fallbackQuickLinks.map((l) => (
                    <li key={l.href}><Link href={l.href} className="relative flex min-h-4 min-w-11 items-center after:absolute after:content-[''] after:[inset:-14px_0] text-xs text-white/60 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">{l.label}</Link></li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-heading font-semibold text-white text-xs uppercase tracking-wider mb-3">Company</h3>
                <ul className="space-y-7">
                  {[
                    { label: "About Us", href: SITE_LINKS.footer.about.href },
                    { label: "Contact", href: SITE_LINKS.footer.contact.href },
                    { label: "Privacy Policy", href: SITE_LINKS.footer.privacy.href },
                    { label: "Disclaimer", href: SITE_LINKS.footer.disclaimer.href },
                  ].map((l) => (
                    <li key={l.href}><Link href={l.href} className="relative flex min-h-4 min-w-11 items-center after:absolute after:content-[''] after:[inset:-14px_0] text-xs text-white/60 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">{l.label}</Link></li>
                  ))}
                  {/* Direct mailto in the footer (owner brief S0-5 A.3) */}
                  <li>
                    <a href="mailto:contact@indianexaminfo.com" className="relative flex min-h-4 min-w-11 items-center after:absolute after:content-[''] after:[inset:-14px_0] text-xs text-white/60 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                      contact@indianexaminfo.com
                    </a>
                  </li>
                </ul>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom bar. gray-300, not gray-400: on the #1a3c6e footer, gray-400 is 4.31:1 with
          12px text, which fails WCAG AA by 0.19 (owner batch 13, P1 — measured by axe on all
          twenty top vacancy pages). gray-300 is the next shade in the same palette. */}
      <div className="border-t border-white/10">
        <div className="container mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p className="text-xs text-gray-300">
            © {year} {siteConfig.organization.name}. Not affiliated with any government body.
          </p>
          <div className="flex items-center gap-4 text-xs text-gray-300">
            {/* Batch 16: 48 px effective height and width, inside the bar's py-4. */}
            <Link href={SITE_LINKS.footer.privacy.href} className="relative hover:text-white transition-colors after:absolute after:content-[''] after:[inset:-16px_-4px]">Privacy</Link>
            <Link href={SITE_LINKS.footer.disclaimer.href} className="relative hover:text-white transition-colors after:absolute after:content-[''] after:[inset:-16px_-4px]">Disclaimer</Link>
            <Link href={SITE_LINKS.footer.contact.href} className="relative hover:text-white transition-colors after:absolute after:content-[''] after:[inset:-16px_-4px]">Contact</Link>
            <Link href={SITE_LINKS.footer.about.href} className="relative hover:text-white transition-colors after:absolute after:content-[''] after:[inset:-16px_-7px]">About</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
