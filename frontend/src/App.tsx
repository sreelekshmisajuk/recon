import { useCallback, useEffect } from "react";
import { Sidebar } from "@/components/Sidebar";
import { TopBar } from "@/components/TopBar";
import { AccountPage } from "@/pages/AccountPage";
import { DecisionsPage } from "@/pages/DecisionsPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { PlaygroundPage } from "@/pages/PlaygroundPage";
import { PolicyCenterPage } from "@/pages/PolicyCenterPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { useUIStore } from "@/store/ui";
import type { NavPageId } from "@/types/recon";

const VALID_PAGES = new Set<NavPageId>([
  "overview",
  "decisions",
  "policies",
  "playground",
  "settings",
  "account",
]);

function parseHash(hash: string): NavPageId {
  const slug = hash.replace(/^#\/?/, "").split("/")[0];
  if (slug === "activity") return "decisions";
  if (slug === "knowledge") return "policies";
  if (slug === "mcp" || slug === "settingsui") return "settings";
  return VALID_PAGES.has(slug as NavPageId) ? (slug as NavPageId) : "overview";
}

export default function App() {
  const {
    activePage,
    sidebarCollapsed,
    mobileDrawerOpen,
    globalSearch,
    setActivePage,
    toggleSidebarCollapsed,
    setMobileDrawerOpen,
    setGlobalSearch,
    setSelectedDecisionId,
  } = useUIStore();

  const syncFromHash = useCallback(() => {
    if (!window.location.hash) {
      window.history.replaceState(null, "", "#/overview");
    }
    setActivePage(parseHash(window.location.hash));
    setMobileDrawerOpen(false);
  }, [setActivePage, setMobileDrawerOpen]);

  useEffect(() => {
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [syncFromHash]);

  const navigate = useCallback(
    (page: NavPageId) => {
      const nextHash = `#/${page}`;
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      setActivePage(page);
      setMobileDrawerOpen(false);
    },
    [setActivePage, setMobileDrawerOpen],
  );

  const handleInspectDecision = useCallback(
    (id: string) => {
      setSelectedDecisionId(id);
      navigate("decisions");
    },
    [navigate, setSelectedDecisionId],
  );

  return (
    <div className="flex min-h-screen bg-[#0B1120] text-[#F1F5F9]">
      <Sidebar
        activePage={activePage}
        onSelectPage={navigate}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
        mobileOpen={mobileDrawerOpen}
        onCloseMobile={() => setMobileDrawerOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activePage={activePage}
          searchQuery={globalSearch}
          onSearchChange={setGlobalSearch}
          onSearchSubmit={() => navigate("decisions")}
          onOpenMobileMenu={() => setMobileDrawerOpen(true)}
        />

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activePage === "overview" && (
            <OverviewPage
              onNavigate={navigate}
              onInspectActivity={handleInspectDecision}
            />
          )}
          {activePage === "decisions" && <DecisionsPage />}
          {activePage === "policies" && <PolicyCenterPage />}
          {activePage === "playground" && <PlaygroundPage />}
          {activePage === "settings" && <SettingsPage />}
          {activePage === "account" && <AccountPage />}
        </main>
      </div>
    </div>
  );
}
