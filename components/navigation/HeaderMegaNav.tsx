"use client";

/**
 * HeaderMegaNav — Client component for desktop navigation triggers
 * and mobile toggle. Uses hover intent with 60ms open / 200ms close delay.
 * Full trees load on first open; initial HTML carries only pillar summaries.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, X, Search } from "lucide-react";
import { NavigationPanel } from "./NavigationPanel";
import { MegaMenuMobileLazy } from "./MegaMenuMobileLazy";
import { ScreenReaderAnnounce } from "./ScreenReaderAnnounce";
import type { NavigationTree, NavigationPillar, QuickAccessItem } from "@/types/navigation";
import type { NavigationPillarSummary } from "@/services/navigationService";

interface Props {
  pillars: NavigationPillarSummary[];
  quickAccessItems: QuickAccessItem[];
}

export function HeaderMegaNav({ pillars, quickAccessItems }: Props) {
  const [activePillar, setActivePillar] = useState<NavigationPillar | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [trees, setTrees] = useState<NavigationTree[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadTrees = useCallback(async () => {
    if (trees.length > 0 || loading) return;
    setLoading(true);
    setLoadError(false);
    try {
      const response = await fetch("/api/navigation", { cache: "force-cache" });
      if (!response.ok) throw new Error(`navigation HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("navigation response was not an array");
      setTrees(data as NavigationTree[]);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [loading, trees.length]);

  const handleMouseEnter = useCallback((pillar: NavigationPillar) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    void loadTrees();
    hoverTimerRef.current = setTimeout(() => setActivePillar(pillar), 60);
  }, [loadTrees]);

  const handleMouseLeave = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    closeTimerRef.current = setTimeout(() => setActivePillar(null), 200);
  }, []);

  const handlePanelMouseEnter = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const handlePanelMouseLeave = useCallback(() => {
    closeTimerRef.current = setTimeout(() => setActivePillar(null), 200);
  }, []);

  const handleClose = useCallback(() => {
    setActivePillar(null);
  }, []);

  // Close the mega menu on any route change — catches Link clicks that don't
  // trigger a full page reload (Next.js client-side navigation).
  const pathname = usePathname();
  useEffect(() => {
    setActivePillar(null);
    setMobileOpen(false);
  }, [pathname]);

  const activeTree = trees.find((p) => p.pillar === activePillar) ?? null;
  const activeLabel = pillars.find((p) => p.pillar === activePillar)?.label ?? "";

  const toggleMobile = () => {
    if (mobileOpen) {
      setMobileOpen(false);
      return;
    }
    setMobileOpen(true);
    void loadTrees();
  };

  return (
    <>
      <ScreenReaderAnnounce
        message={activePillar ? `${activeLabel} navigation ${activeTree ? "expanded" : "loading"}` : ""}
      />

      <nav className="hidden lg:flex items-center gap-1 flex-1" aria-label="Main navigation">
        {pillars.map((tree) => (
          <div
            key={tree.pillar}
            className="relative"
            onMouseEnter={() => handleMouseEnter(tree.pillar)}
            onFocus={() => handleMouseEnter(tree.pillar)}
            onMouseLeave={handleMouseLeave}
          >
            <Link
              href={tree.href}
              prefetch={false}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-md transition-all duration-150 ${
                activePillar === tree.pillar
                  ? "text-primary bg-primary/8 shadow-sm"
                  : "text-gray-700 hover:text-primary hover:bg-gray-50"
              }`}
              aria-haspopup="true"
              aria-expanded={activePillar === tree.pillar}
            >
              {tree.label}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  activePillar === tree.pillar ? "rotate-180" : ""
                }`}
              />
            </Link>
          </div>
        ))}
      </nav>

      {activeTree && (
        <NavigationPanel
          tree={activeTree}
          onClose={handleClose}
          onPanelMouseEnter={handlePanelMouseEnter}
          onPanelMouseLeave={handlePanelMouseLeave}
        />
      )}

      {((activePillar && !activeTree) || (mobileOpen && trees.length === 0)) && (
        <div
          className="fixed top-[56px] left-0 right-0 z-50 border-t border-gray-100 bg-white px-4 py-6 shadow-xl"
          role="dialog"
          aria-label={`${activeLabel || "Site"} navigation`}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setActivePillar(null);
              setMobileOpen(false);
            }
          }}
          onMouseEnter={handlePanelMouseEnter}
          onMouseLeave={handlePanelMouseLeave}
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <p className="text-sm text-gray-600" role="status">
              {loadError ? "Navigation could not be loaded." : "Loading navigation…"}
            </p>
            {loadError ? (
              <button type="button" onClick={() => void loadTrees()} className="rounded border border-border px-3 py-1.5 text-sm font-semibold text-primary">
                Retry
              </button>
            ) : (
              <button type="button" onClick={() => { setActivePillar(null); setMobileOpen(false); }} className="rounded border border-border px-3 py-1.5 text-sm text-gray-600">
                Close
              </button>
            )}
          </div>
        </div>
      )}

      <div className="flex items-center gap-1.5 ml-auto">
        <Link
          href="/search"
          prefetch={false}
          className="relative p-2 text-gray-500 hover:text-primary rounded-md hover:bg-gray-50 transition-colors after:absolute after:content-[''] after:[inset:-7px_0_-7px_-14px]"
          aria-label="Search"
        >
          <Search className="w-[18px] h-[18px]" />
        </Link>
        <button
          onClick={toggleMobile}
          className="relative lg:hidden p-2 text-gray-500 hover:text-primary rounded-md hover:bg-gray-50 transition-colors after:absolute after:content-[''] after:[inset:-6px]"
          aria-label="Toggle menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && trees.length > 0 && (
        <MegaMenuMobileLazy
          pillars={trees}
          quickAccessItems={quickAccessItems}
          onClose={() => setMobileOpen(false)}
        />
      )}
    </>
  );
}
