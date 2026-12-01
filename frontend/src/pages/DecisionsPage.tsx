import {
  ArrowLeft,
  ArrowUpDown,
  ChevronRight,
  FileText,
  Scale,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { TableSkeleton } from "@/components/Skeletons";
import { StatusBadge } from "@/components/StatusBadge";
import { Card } from "@/components/motion/card";
import { useDecisions } from "@/hooks/useReconQueries";
import { formatAbsoluteTime, formatRelativeTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/store/ui";
import type { EvaluationStatus } from "@/types/recon";

type StatusFilter = "all" | EvaluationStatus;

const FILTER_OPTIONS: Array<{ key: StatusFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "allowed", label: "Allowed" },
  { key: "warning", label: "Warning" },
  { key: "needs_approval", label: "Needs approval" },
  { key: "blocked", label: "Blocked" },
];

const HARNESS_LAYERS = ["Safety", "Guardrails", "Behaviour", "LLM"] as const;

export function DecisionsPage() {
  const decisionsQuery = useDecisions();
  const {
    globalSearch,
    selectedDecisionId,
    setSelectedDecisionId,
    decisionsFilter: statusFilter,
    setDecisionsFilter: setStatusFilter,
  } = useUIStore();

  const [search, setSearch] = useState(globalSearch);
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (globalSearch) setSearch(globalSearch);
  }, [globalSearch]);

  const allDecisions = decisionsQuery.data ?? [];

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: allDecisions.length,
      allowed: 0,
      warning: 0,
      needs_approval: 0,
      blocked: 0,
    };
    for (const item of allDecisions) {
      counts[item.status] += 1;
    }
    return counts;
  }, [allDecisions]);

  const filteredDecisions = useMemo(() => {
    const ordered = sortOrder === "oldest" ? [...allDecisions].reverse() : allDecisions;
    const q = search.trim().toLowerCase();
    return ordered.filter((d) => {
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (
        q &&
        !d.request_summary.toLowerCase().includes(q) &&
        !d.applicable_policy.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allDecisions, sortOrder, search, statusFilter]);

  const selected =
    filteredDecisions.find((d) => d.id === selectedDecisionId) ??
    filteredDecisions[0] ??
    null;

  const handleRowKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (filteredDecisions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = Math.min(filteredDecisions.length - 1, index + 1);
      setSelectedDecisionId(filteredDecisions[next].id);
      rowRefs.current[next]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prev = Math.max(0, index - 1);
      setSelectedDecisionId(filteredDecisions[prev].id);
      rowRefs.current[prev]?.focus();
    } else if (event.key === "Enter") {
      event.preventDefault();
      setMobileShowDetail(true);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#1E293B] pb-5 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[#F8FAFC]">
            Decisions
          </h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">
            Inspect what Recon allowed, warned about, or blocked—and the policy evidence behind each verdict.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64 sm:flex-initial">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by request or policy..."
              aria-label="Filter decisions"
              className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#141E30] pr-8 pl-8 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:bg-[#0E1626] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6] [&::-webkit-search-cancel-button]:hidden"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear filter"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#64748B] hover:text-[#E2E8F0]"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              setSortOrder((prev) => (prev === "newest" ? "oldest" : "newest"))
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#23304A] bg-[#141E30] px-3 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#334566] hover:bg-[#1A2740] hover:text-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
          >
            <ArrowUpDown className="size-3.5 text-[#64748B]" aria-hidden="true" />
            <span>{sortOrder === "newest" ? "Newest first" : "Oldest first"}</span>
          </button>
        </div>
      </div>

      {/* Segmented Status Filter Bar */}
      <div
        role="tablist"
        aria-label="Filter decisions by status"
        className="flex flex-wrap items-center gap-2"
      >
        {FILTER_OPTIONS.map((opt) => {
          const active = statusFilter === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setStatusFilter(opt.key);
                setMobileShowDetail(false);
              }}
              className={cn(
                "inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]",
                active
                  ? "bg-[#3B82F6] text-white shadow-[0_1px_4px_rgba(59,130,246,0.35)]"
                  : "border border-[#23304A] bg-[#141E30] text-[#94A3B8] hover:border-[#334566] hover:bg-[#1A2740] hover:text-[#E2E8F0]",
              )}
            >
              <span>{opt.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold tabular-nums",
                  active
                    ? "bg-white/20 text-white"
                    : "bg-[#0E1626] text-[#94A3B8]",
                )}
              >
                {statusCounts[opt.key]}
              </span>
            </button>
          );
        })}
      </div>

      {decisionsQuery.isError && (
        <ErrorState
          onRetry={() => void decisionsQuery.refetch()}
          isRetrying={decisionsQuery.isFetching}
        />
      )}

      {decisionsQuery.isPending && !decisionsQuery.data ? (
        <TableSkeleton rows={4} />
      ) : filteredDecisions.length === 0 ? (
        <EmptyState
          Icon={Scale}
          title={
            allDecisions.length === 0
              ? "No decisions logged yet"
              : "No decisions match your filters"
          }
          description="Evaluations executed via AI Playground or MCP appear here with policy evidence and recommended next steps."
          actionLabel={allDecisions.length > 0 ? "Clear filters" : undefined}
          onAction={
            allDecisions.length > 0
              ? () => {
                  setSearch("");
                  setStatusFilter("all");
                }
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Master List (5 cols) */}
          <section
            aria-label="Decisions list"
            className={cn(
              "overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] shadow-[0_1px_2px_rgba(2,6,23,0.45)] lg:col-span-5",
              mobileShowDetail ? "hidden lg:block" : "block",
            )}
          >
            <div className="flex items-center justify-between border-b border-[#23304A] bg-[#0E1626] px-4 py-2.5 text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
              <span>Evaluations ({filteredDecisions.length})</span>
              <span className="font-normal text-[#64748B] normal-case">Arrow keys to navigate</span>
            </div>

            <div
              role="listbox"
              aria-label="Evaluated requests"
              className="max-h-[680px] divide-y divide-[#1E293B] overflow-y-auto"
            >
              {filteredDecisions.map((item, idx) => {
                const active = selected?.id === item.id;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      rowRefs.current[idx] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setSelectedDecisionId(item.id);
                      setMobileShowDetail(true);
                    }}
                    onKeyDown={(e) => handleRowKeyDown(e, idx)}
                    className={cn(
                      "flex w-full flex-col gap-2 border-l-[3px] px-4 py-3.5 text-left transition-colors duration-150",
                      "focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#3B82F6]",
                      active
                        ? "border-l-[#3B82F6] bg-[#3B82F6]/12"
                        : "border-l-transparent hover:bg-[#1A2740]",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status={item.status} />
                      <span className="text-[11px] text-[#94A3B8] tabular-nums">
                        {formatRelativeTime(item.time)}
                      </span>
                    </div>

                    <p className="line-clamp-2 text-[13.5px] leading-[20px] font-medium text-[#F1F5F9]">
                      {item.request_summary}
                    </p>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                      <span className="truncate">{item.applicable_policy}</span>
                      {item.is_seed && (
                        <span className="shrink-0 rounded border border-[#23304A] bg-[#0E1626] px-1.5 py-0.5 text-[10px] font-medium text-[#94A3B8]">
                          Sample
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right Detail Panel (7 cols) */}
          {selected && (
            <section
              aria-label="Decision reasoning"
              className={cn(
                "lg:col-span-7",
                mobileShowDetail ? "block" : "hidden lg:block",
              )}
            >
              <Card
                size="compact"
                className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
              >
                {/* Header */}
                <div className="flex flex-col gap-3 border-b border-[#23304A] bg-[#0E1626] px-6 py-4">
                  <div className="lg:hidden">
                    <button
                      type="button"
                      onClick={() => setMobileShowDetail(false)}
                      className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#23304A] bg-[#141E30] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC]"
                    >
                      <ArrowLeft className="size-3.5" aria-hidden="true" />
                      <span>Back to decisions</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status={selected.status} />
                    <span className="text-xs text-[#94A3B8] tabular-nums">
                      {formatAbsoluteTime(selected.time)}
                    </span>
                  </div>

                  <h2 className="text-[17px] leading-[24px] font-semibold text-[#F8FAFC]">
                    {selected.request_summary}
                  </h2>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                    <span className="font-medium text-[#E2E8F0]">
                      {selected.applicable_policy}
                    </span>
                    <span className="text-[#475569]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B]">
                      {selected.id.slice(0, 8)}
                    </span>
                  </div>
                </div>

                {/* Body Sections */}
                <div className="divide-y divide-[#1E293B]">
                  {/* 1. Deterministic Policy Evaluation */}
                  <div className="px-6 py-5">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <h3 className="text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                        Deterministic Policy Evaluation
                      </h3>
                      <span className="rounded-full border border-[#23304A] bg-[#0E1626] px-2 py-0.5 text-[10px] font-medium text-[#CBD5E1]">
                        Verified Evidence
                      </span>
                    </div>

                    <p className="text-[13.5px] leading-[22px] text-[#E2E8F0]">
                      {selected.deterministic_evaluation}
                    </p>

                    {selected.conflicts_detected.length > 0 && (
                      <ul className="mt-3 space-y-1.5">
                        {selected.conflicts_detected.map((conflict, idx) => (
                          <li
                            key={idx}
                            className="rounded-[8px] border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3 py-2 text-xs leading-5 text-[#FDA4AF]"
                          >
                            {conflict}
                          </li>
                        ))}
                      </ul>
                    )}

                    {selected.matched_docs.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {selected.matched_docs.map((doc) => (
                          <span
                            key={doc}
                            className="inline-flex items-center gap-1 rounded-[6px] border border-[#23304A] bg-[#0E1626] px-2 py-1 font-mono text-[11px] text-[#CBD5E1]"
                          >
                            <FileText className="size-3 text-[#60A5FA]" aria-hidden="true" />
                            <span>{doc}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 2. LLM-Generated Explanation */}
                  <div className="px-6 py-5">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <h3 className="text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                        LLM-Generated Explanation
                      </h3>
                      <span className="rounded-full border border-[#6366F1]/30 bg-[#6366F1]/12 px-2 py-0.5 text-[10px] font-medium text-[#A5B4FC]">
                        Model Narrative
                      </span>
                    </div>

                    <div className="rounded-[10px] border border-[#23304A] bg-[#0E1626] p-4">
                      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#94A3B8]">
                        <ShieldCheck className="size-3.5 text-[#60A5FA]" aria-hidden="true" />
                        <span>Recon</span>
                      </div>
                      <p className="whitespace-pre-wrap text-[13.5px] leading-[22px] text-[#CBD5E1]">
                        {selected.llm_explanation}
                      </p>
                    </div>
                  </div>

                  {/* 3. Recommended Human Action */}
                  <div className="px-6 py-5">
                    <h3 className="mb-2 text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                      Recommended Human Action
                    </h3>
                    <div className="rounded-[10px] border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-4 py-3 text-[13.5px] leading-[21px] font-medium text-[#BFDBFE]">
                      {selected.recommended_human_action}
                    </div>
                  </div>

                  {/* Harness Path Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0E1626] px-6 py-3.5">
                    <span className="text-[11px] font-semibold tracking-wider text-[#94A3B8] uppercase">
                      Harness Layer
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {HARNESS_LAYERS.map((layerName, idx) => {
                        const acting =
                          layerName.toLowerCase() ===
                          (selected.layer === "none" ? "guardrails" : selected.layer.toLowerCase());
                        return (
                          <Fragment key={layerName}>
                            <span
                              className={cn(
                                "rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                                acting
                                  ? "border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#93C5FD]"
                                  : "border-[#23304A] bg-[#141E30] text-[#64748B]",
                              )}
                            >
                              {layerName}
                            </span>
                            {idx < HARNESS_LAYERS.length - 1 && (
                              <ChevronRight className="size-3 text-[#475569]" aria-hidden="true" />
                            )}
                          </Fragment>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </Card>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
