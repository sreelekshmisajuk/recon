import {
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  Settings,
  Shield,
  ShieldCheck,
  Terminal,
  User,
  X,
} from "lucide-react";
import { useEffect } from "react";
import { useCurrentUser, useSettings } from "@/hooks/useReconQueries";
import { cn } from "@/lib/utils";
import type { NavPageId } from "@/types/recon";

interface SidebarProps {
  activePage: NavPageId;
  onSelectPage: (page: NavPageId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const CORE_ITEMS: Array<{
  id: NavPageId;
  label: string;
  Icon: typeof LayoutDashboard;
}> = [
  { id: "overview", label: "Overview", Icon: LayoutDashboard },
  { id: "playground", label: "AI Playground", Icon: Terminal },
  { id: "decisions", label: "Decisions", Icon: Scale },
  { id: "policies", label: "Policy Center", Icon: Shield },
  { id: "settings", label: "Settings", Icon: Settings },
];

export function Sidebar({
  activePage,
  onSelectPage,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const settingsQuery = useSettings();
  const userQuery = useCurrentUser();
  const workspaceName = settingsQuery.data?.workspace_name ?? "Northwind";
  const environment = settingsQuery.data?.environment ?? "Development";
  const signedInUser = userQuery.data;

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen, onCloseMobile]);

  const renderNavLink = (
    id: NavPageId,
    label: string,
    Icon: typeof LayoutDashboard,
    isCollapsed: boolean,
  ) => {
    const active = activePage === id;
    return (
      <a
        key={id}
        href={`#/${id}`}
        aria-current={active ? "page" : undefined}
        title={isCollapsed ? label : undefined}
        onClick={(e) => {
          e.preventDefault();
          onSelectPage(id);
          onCloseMobile();
        }}
        className={cn(
          "relative flex items-center gap-2.5 rounded-[8px] px-3 py-2 text-[13.5px] font-medium transition-colors duration-150",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]",
          isCollapsed && "justify-center px-2",
          active
            ? "bg-[#3B82F6]/14 text-[#F8FAFC] ring-1 ring-[#3B82F6]/30"
            : "text-[#94A3B8] hover:bg-[#162033] hover:text-[#E2E8F0]",
        )}
      >
        <Icon
          className={cn("size-4 shrink-0", active ? "text-[#60A5FA]" : "text-[#64748B]")}
          aria-hidden="true"
        />
        {!isCollapsed && <span className="truncate">{label}</span>}
      </a>
    );
  };

  const renderContent = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex h-full flex-col justify-between bg-[#0E1525] px-3 py-4">
      <div className="flex flex-col gap-6">
        <div
          className={cn(
            "flex items-center justify-between gap-2 px-1",
            isCollapsed && "justify-center",
          )}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-gradient-to-br from-[#3B82F6] to-[#6366F1] text-white shadow-[0_2px_8px_rgba(59,130,246,0.35)]"
              aria-hidden="true"
            >
              <ShieldCheck className="size-4" strokeWidth={2.2} />
            </div>
            {!isCollapsed && (
              <div className="flex flex-col">
                <span className="text-[15px] leading-tight font-semibold tracking-tight text-[#F8FAFC]">
                  Recon
                </span>
                <span className="text-[11px] leading-tight text-[#64748B]">
                  {workspaceName} · {environment}
                </span>
              </div>
            )}
          </div>

          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="rounded-[8px] p-1.5 text-[#94A3B8] hover:bg-[#1A2740] hover:text-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <nav aria-label="Primary navigation" className="flex flex-col gap-1">
          {CORE_ITEMS.map(({ id, label, Icon }) =>
            renderNavLink(id, label, Icon, isCollapsed),
          )}
        </nav>
      </div>

      <div className="flex flex-col gap-1 border-t border-[#1E293B] pt-3">
        {renderNavLink(
          "account",
          signedInUser ? signedInUser.name : "Sign in / Register",
          User,
          isCollapsed,
        )}

        {!isMobile && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-xs font-medium text-[#94A3B8] transition-colors duration-150 hover:bg-[#162033] hover:text-[#E2E8F0]",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]",
              isCollapsed && "justify-center px-2",
            )}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <>
                <PanelLeftClose className="size-4 shrink-0" aria-hidden="true" />
                <span>Collapse</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        aria-label="Sidebar"
        className={cn(
          "hidden shrink-0 border-r border-[#1E293B] bg-[#0E1525] transition-[width] duration-150 lg:sticky lg:top-0 lg:block lg:h-screen",
          collapsed ? "w-[68px]" : "w-[236px]",
        )}
      >
        {renderContent(collapsed, false)}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#020617]/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[236px] border-r border-[#1E293B] bg-[#0E1525] shadow-2xl">
            {renderContent(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
