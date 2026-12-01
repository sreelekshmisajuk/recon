import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Database,
  ShieldAlert,
} from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { CardsRowSkeleton, TableSkeleton } from "@/components/Skeletons";
import { StatCard } from "@/components/StatCard";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/motion/button/base";
import { Card } from "@/components/motion/card";
import { useActivity, useDashboardSummary, useSettings } from "@/hooks/useReconQueries";
import { formatAbsoluteTime, formatRelativeTime } from "@/lib/formatters";
import { useUIStore } from "@/store/ui";
import type { NavPageId } from "@/types/recon";

interface OverviewPageProps {
  onNavigate: (page: NavPageId) => void;
  onInspectActivity: (id: string) => void;
}

const GETTING_STARTED = [
  { step: "Review company policies", page: "policies" as NavPageId },
  { step: "Configure AI provider", page: "settings" as NavPageId },
  { step: "Run a policy check", page: "playground" as NavPageId },
];

export function OverviewPage({ onNavigate, onInspectActivity }: OverviewPageProps) {
  const summaryQuery = useDashboardSummary();
  const activityQuery = useActivity({ sort: "newest" });
  const settingsQuery = useSettings();
  const { setDecisionsFilter, setPolicyCenterTab } = useUIStore();

  const summary = summaryQuery.data;
  const recentActivity = (activityQuery.data ?? []).slice(0, 6);
  const enforcementMode = settingsQuery.data?.enforcement_mode ?? "balanced";
  const warningTargetFilter =
    summary && summary.needs_approval > 0 && summary.needs_approval === summary.warnings
      ? "needs_approval"
      : "warning";

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#1E293B] pb-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[#F8FAFC]">
            Overview
          </h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">
            Monitor how Recon evaluates AI interactions against active Northwind policies.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setPolicyCenterTab("policies");
              onNavigate("policies");
            }}
            className="h-9 rounded-[8px] border border-[#23304A] bg-[#141E30] px-3.5 text-xs font-medium text-[#E2E8F0] hover:border-[#334566] hover:bg-[#1A2740]"
          >
            View Policies
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => onNavigate("playground")}
            className="h-9 rounded-[8px] bg-[#3B82F6] px-3.5 text-xs font-medium text-white shadow-[0_1px_2px_rgba(37,99,235,0.4)] hover:bg-[#2563EB]"
          >
            <span>Evaluate Request</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {summaryQuery.isError && (
        <ErrorState
          onRetry={() => {
            void summaryQuery.refetch();
            void activityQuery.refetch();
          }}
          isRetrying={summaryQuery.isFetching}
        />
      )}

      {/* Top 4 KPI Summary Cards */}
      {summaryQuery.isPending && !summary ? (
        <CardsRowSkeleton count={4} />
      ) : (
        <section
          aria-label="Policy evaluation summary"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <StatCard
            label="Policy Checks"
            value={summary?.policy_checks ?? 0}
            Icon={Activity}
            iconColorClass="text-[#60A5FA]"
            iconBgClass="bg-[#3B82F6]/15"
            accentBarClass="bg-gradient-to-r from-[#3B82F6] to-[#60A5FA]"
            hint="View all"
            onClick={() => {
              setDecisionsFilter("all");
              onNavigate("decisions");
            }}
          />
          <StatCard
            label="Warnings"
            value={summary?.warnings ?? 0}
            Icon={AlertTriangle}
            iconColorClass="text-[#FBBF24]"
            iconBgClass="bg-[#F59E0B]/15"
            accentBarClass="bg-gradient-to-r from-[#F59E0B] to-[#FBBF24]"
            hint="Inspect"
            onClick={() => {
              setDecisionsFilter(warningTargetFilter);
              onNavigate("decisions");
            }}
          />
          <StatCard
            label="Blocked Actions"
            value={summary?.blocked_actions ?? 0}
            Icon={ShieldAlert}
            iconColorClass="text-[#FB7185]"
            iconBgClass="bg-[#F43F5E]/15"
            accentBarClass="bg-gradient-to-r from-[#F43F5E] to-[#FB7185]"
            hint="Review blocks"
            onClick={() => {
              setDecisionsFilter("blocked");
              onNavigate("decisions");
            }}
          />
          <StatCard
            label="Knowledge Sources"
            value={summary?.knowledge_sources ?? 0}
            Icon={BookOpen}
            iconColorClass="text-[#34D399]"
            iconBgClass="bg-[#10B981]/15"
            accentBarClass="bg-gradient-to-r from-[#10B981] to-[#2DD4BF]"
            hint="Open docs"
            onClick={() => {
              setPolicyCenterTab("docs");
              onNavigate("policies");
            }}
          />
        </section>
      )}

      {/* Main Balanced Two-Column Grid */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Primary Column (8 cols): Recent Checks Table */}
        <section aria-label="Recent checks" className="lg:col-span-8">
          <Card
            size="compact"
            className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
          >
            <div className="flex items-center justify-between border-b border-[#23304A] bg-[#0E1626] px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-[#F1F5F9]">Recent Checks</h2>
                <p className="text-xs text-[#94A3B8]">
                  Latest AI requests evaluated against Northwind policies
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("decisions")}
                className="inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1 text-xs font-medium text-[#60A5FA] transition-colors hover:bg-[#3B82F6]/15 hover:text-[#93C5FD]"
              >
                <span>View all</span>
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>

            {activityQuery.isPending && !activityQuery.data ? (
              <div className="p-4">
                <TableSkeleton rows={4} />
              </div>
            ) : recentActivity.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  Icon={Activity}
                  title="No evaluation activity recorded yet"
                  description="Run a request in AI Playground or connect an MCP client to record policy checks."
                  actionLabel="Evaluate a request"
                  onAction={() => onNavigate("playground")}
                />
                <div className="mt-4 border-t border-[#1E293B] pt-4">
                  <div className="mb-2.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
                    Getting Started
                  </div>
                  <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {GETTING_STARTED.map((item, idx) => (
                      <li key={item.step}>
                        <button
                          type="button"
                          onClick={() => onNavigate(item.page)}
                          className="flex w-full items-center gap-2 rounded-[8px] border border-[#23304A] bg-[#0E1626] px-3 py-2 text-left text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#334566] hover:bg-[#1A2740]"
                        >
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#3B82F6]/20 text-[11px] font-semibold text-[#60A5FA]">
                            {idx + 1}
                          </span>
                          <span className="truncate">{item.step}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#1E293B] bg-[#0E1626]/60 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
                        <th className="px-5 py-2.5">Request</th>
                        <th className="px-4 py-2.5">Result</th>
                        <th className="hidden px-4 py-2.5 sm:table-cell">Policy</th>
                        <th className="px-5 py-2.5 text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B]">
                      {recentActivity.map((item) => (
                        <tr
                          key={item.id}
                          onClick={() => onInspectActivity(item.id)}
                          className="cursor-pointer transition-colors duration-150 hover:bg-[#1A2740]"
                        >
                          <td className="max-w-[320px] px-5 py-3.5">
                            <div className="truncate text-[13.5px] font-medium text-[#F1F5F9]">
                              {item.request}
                            </div>
                            <div className="mt-0.5 truncate text-xs text-[#94A3B8]">
                              {item.detected_action}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-middle">
                            <StatusBadge status={item.status} />
                          </td>
                          <td className="hidden px-4 py-3.5 align-middle text-xs text-[#CBD5E1] sm:table-cell">
                            {item.policy_title || "General alignment"}
                          </td>
                          <td className="px-5 py-3.5 text-right align-middle text-xs whitespace-nowrap text-[#94A3B8] tabular-nums">
                            {formatRelativeTime(item.time)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E293B] bg-[#0E1626] px-5 py-3">
                  <span className="text-xs text-[#94A3B8]">
                    Click any row to inspect deterministic evidence and guidance
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate("playground")}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#60A5FA] hover:text-[#93C5FD]"
                  >
                    <span>Test another scenario</span>
                    <ArrowRight className="size-3" aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </Card>
        </section>

        {/* Right Rail (4 cols): Policy Health + Quick Navigation */}
        <aside className="flex flex-col gap-5 lg:col-span-4">
          <Card
            size="compact"
            className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
          >
            <div className="flex items-center justify-between border-b border-[#23304A] bg-[#0E1626] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Database className="size-4 text-[#60A5FA]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#F1F5F9]">Policy Health</h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#34D399]">
                <CheckCircle2 className="size-3 text-[#10B981]" aria-hidden="true" />
                <span>{summary?.retrieval_status ?? "Ready"}</span>
              </span>
            </div>

            <dl className="divide-y divide-[#1E293B] px-5 text-xs">
              <div className="flex items-center justify-between py-3">
                <dt className="text-[#94A3B8]">Enforcement mode</dt>
                <dd className="rounded-full border border-[#3B82F6]/30 bg-[#3B82F6]/12 px-2 py-0.5 text-[11px] font-medium capitalize text-[#93C5FD]">
                  {enforcementMode}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-[#94A3B8]">Active policies</dt>
                <dd className="font-semibold text-[#F1F5F9] tabular-nums">
                  {summary?.active_policies ?? 0}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-[#94A3B8]">Indexed knowledge</dt>
                <dd className="font-semibold text-[#F1F5F9] tabular-nums">
                  {summary?.indexed_knowledge_sources ?? 0} docs
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="shrink-0 text-[#94A3B8]">Last sync</dt>
                <dd className="truncate text-right text-[#CBD5E1] tabular-nums">
                  {summary?.last_sync_at
                    ? formatAbsoluteTime(summary.last_sync_at)
                    : "Not available"}
                </dd>
              </div>
            </dl>
          </Card>
        </aside>
      </div>
    </div>
  );
}
