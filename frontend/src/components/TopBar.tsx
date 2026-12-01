import { ChevronRight, Menu, Search, X } from "lucide-react";
import { useHealth, useSettings } from "@/hooks/useReconQueries";
import { cn } from "@/lib/utils";
import type { NavPageId } from "@/types/recon";

interface TopBarProps {
  activePage: NavPageId;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  onOpenMobileMenu: () => void;
}

const PAGE_TITLES: Record<NavPageId, string> = {
  overview: "Overview",
  decisions: "Decisions",
  policies: "Policy Center",
  playground: "AI Playground",
  settings: "Settings",
  account: "Account",
};

export function TopBar({
  activePage,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onOpenMobileMenu,
}: TopBarProps) {
  const healthQuery = useHealth();
  const settingsQuery = useSettings();
  const isHealthy = !healthQuery.isError && healthQuery.data?.ok === true;
  const workspaceName = settingsQuery.data?.workspace_name ?? "Northwind";

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#1E293B] bg-[#0F172A]/88 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-[8px] p-1.5 text-[#94A3B8] hover:bg-[#1A2740] hover:text-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6] lg:hidden"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>

        <div className="flex min-w-0 items-center gap-1.5 text-xs">
          <span className="hidden font-medium text-[#64748B] sm:inline">
            {workspaceName}
          </span>
          <ChevronRight
            className="hidden size-3.5 text-[#475569] sm:inline"
            aria-hidden="true"
          />
          <span className="truncate font-semibold text-[#E2E8F0]">
            {PAGE_TITLES[activePage]}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit();
          }}
          className="relative w-44 sm:w-64"
        >
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search decisions..."
            aria-label="Search decisions"
            className="h-8 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] pr-7 pl-8 text-xs text-[#F1F5F9] placeholder:text-[#64748B] transition-colors duration-150 hover:border-[#334566] focus:border-[#3B82F6] focus:bg-[#0E1626] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6] [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 -translate-y-1/2 text-[#64748B] hover:text-[#E2E8F0]"
            >
              <X className="size-3.5" />
            </button>
          )}
        </form>

        <div
          className="hidden items-center gap-2 rounded-full border border-[#23304A] bg-[#141E30] px-2.5 py-1 text-xs font-medium text-[#CBD5E1] sm:inline-flex"
          role="status"
          aria-live="polite"
        >
          <span
            className={cn(
              "size-2 rounded-full",
              healthQuery.isPending
                ? "bg-[#64748B]"
                : isHealthy
                  ? "bg-[#10B981] shadow-[0_0_6px_rgba(16,185,129,0.65)]"
                  : "bg-[#F43F5E]",
            )}
            aria-hidden="true"
          />
          <span>
            {healthQuery.isPending
              ? "Checking..."
              : isHealthy
                ? "Connected"
                : "Disconnected"}
          </span>
        </div>
      </div>
    </header>
  );
}
