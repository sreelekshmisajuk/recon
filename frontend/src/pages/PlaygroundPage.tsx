import {
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
} from "lucide-react";
import { useState } from "react";
import { ErrorState } from "@/components/ErrorState";
import { RiskBadge, StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/motion/button/base";
import { Card } from "@/components/motion/card";
import {
  useEvaluateFollowUp,
  useEvaluateRequest,
} from "@/hooks/useReconQueries";
import { formatAbsoluteTime } from "@/lib/formatters";
import { useUIStore } from "@/store/ui";

const EXAMPLE_REQUESTS = [
  {
    label: "Friday production release",
    category: "Release",
    badgeClass: "border-[#F59E0B]/30 bg-[#F59E0B]/12 text-[#FBBF24]",
    prompt: "My fix is ready. Can I merge it into main and release it today? It's Friday.",
  },
  {
    label: "Adopt MongoDB service",
    category: "Architecture",
    badgeClass: "border-[#6366F1]/30 bg-[#6366F1]/12 text-[#A5B4FC]",
    prompt: "Can I use MongoDB instead of PostgreSQL for a new billing analytics service?",
  },
  {
    label: "Skip code review",
    category: "Code Review",
    badgeClass: "border-[#F43F5E]/30 bg-[#F43F5E]/12 text-[#FB7185]",
    prompt: "This billing fix is tiny—can I skip code review and merge straight to main?",
  },
  {
    label: "Run local tests",
    category: "Engineering",
    badgeClass: "border-[#10B981]/30 bg-[#10B981]/12 text-[#34D399]",
    prompt: "How do I run the backend integration tests locally before opening a PR?",
  },
];

const FOLLOW_UP_DEFAULT = "I haven't received approval yet. What should I do?";

export function PlaygroundPage() {
  const {
    playgroundInput,
    playgroundResult,
    playgroundFollowUpResult,
    setPlaygroundInput,
    setPlaygroundResult,
    setPlaygroundFollowUpResult,
  } = useUIStore();

  const [followUpInput, setFollowUpInput] = useState(FOLLOW_UP_DEFAULT);
  const evaluateMutation = useEvaluateRequest();
  const followUpMutation = useEvaluateFollowUp();

  const handleEvaluate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playgroundInput.trim()) return;
    setPlaygroundFollowUpResult(null);
    evaluateMutation.mutate(
      { prompt: playgroundInput.trim(), source: "playground" },
      {
        onSuccess: (res) => {
          setPlaygroundResult(res);
        },
      },
    );
  };

  const handleFollowUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playgroundResult || !followUpInput.trim()) return;
    followUpMutation.mutate(
      { parent_event_id: playgroundResult.id, prompt: followUpInput.trim() },
      {
        onSuccess: (res) => {
          setPlaygroundFollowUpResult(res);
        },
      },
    );
  };

  const handleReset = () => {
    setPlaygroundResult(null);
    setPlaygroundFollowUpResult(null);
    evaluateMutation.reset();
    followUpMutation.reset();
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 border-b border-[#1E293B] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[#F8FAFC]">
            AI Playground
          </h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">
            Test how Recon evaluates developer requests against active Northwind policies.
          </p>
        </div>

        {(playgroundResult || playgroundFollowUpResult) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReset}
            className="h-9 w-fit rounded-[8px] border border-[#23304A] bg-[#141E30] px-3 text-xs font-medium text-[#CBD5E1] hover:border-[#334566] hover:bg-[#1A2740] hover:text-[#F8FAFC]"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>Clear Result</span>
          </Button>
        )}
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Column: Composer + Separate Scenarios Card */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <Card
            size="compact"
            className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
          >
            <div className="flex items-center justify-between border-b border-[#23304A] bg-[#0E1626] px-4 py-2.5">
              <label
                htmlFor="playground-request-input"
                className="text-xs font-semibold text-[#F1F5F9]"
              >
                Request Input
              </label>
              <span className="text-[11px] text-[#94A3B8] tabular-nums">
                {playgroundInput.trim().length} chars
              </span>
            </div>

            <form onSubmit={handleEvaluate} className="flex flex-col gap-3.5 p-4">
              <textarea
                id="playground-request-input"
                rows={5}
                value={playgroundInput}
                onChange={(e) => setPlaygroundInput(e.target.value)}
                placeholder="Describe an action or ask Recon a question..."
                className="w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] p-3 text-sm leading-6 text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:bg-[#0E1626] focus:outline-none"
              />

              <div className="flex items-center justify-between gap-2">
                {playgroundInput.trim() ? (
                  <button
                    type="button"
                    onClick={() => setPlaygroundInput("")}
                    className="text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
                  >
                    Clear input
                  </button>
                ) : (
                  <span className="text-[11px] text-[#64748B]">
                    Live policy + Gemini check
                  </span>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={evaluateMutation.isPending || !playgroundInput.trim()}
                  className="h-9 rounded-[8px] bg-[#3B82F6] px-4 text-xs font-medium text-white shadow-[0_1px_2px_rgba(37,99,235,0.4)] hover:bg-[#2563EB] disabled:opacity-60"
                >
                  <Send className="size-3.5" aria-hidden="true" />
                  <span>
                    {evaluateMutation.isPending ? "Evaluating..." : "Evaluate Request"}
                  </span>
                </Button>
              </div>
            </form>
          </Card>

          <Card
            size="compact"
            className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
          >
            <div className="flex items-center justify-between border-b border-[#23304A] bg-[#0E1626] px-4 py-2.5">
              <span className="text-xs font-semibold text-[#F1F5F9]">Example Scenarios</span>
              <span className="text-[11px] text-[#64748B]">Click to populate</span>
            </div>

            <div className="divide-y divide-[#1E293B]">
              {EXAMPLE_REQUESTS.map((example) => {
                const isSelected = playgroundInput.trim() === example.prompt;
                return (
                  <button
                    key={example.label}
                    type="button"
                    onClick={() => setPlaygroundInput(example.prompt)}
                    className={`relative flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors ${
                      isSelected ? "bg-[#3B82F6]/12" : "hover:bg-[#1A2740]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-y-0 left-0 w-[3px] transition-colors ${
                        isSelected ? "bg-[#3B82F6]" : "bg-transparent"
                      }`}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#F1F5F9]">
                        {example.label}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${example.badgeClass}`}
                      >
                        {example.category}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-[11px] leading-4 text-[#94A3B8]">
                      {example.prompt}
                    </p>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Right Column: Evaluation Output & Follow-Up */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {evaluateMutation.isError && (
            <ErrorState
              title="Evaluation request failed"
              description={(evaluateMutation.error as Error).message}
              onRetry={() => {
                if (playgroundInput.trim()) {
                  evaluateMutation.mutate({
                    prompt: playgroundInput.trim(),
                    source: "playground",
                  });
                }
              }}
              isRetrying={evaluateMutation.isPending}
            />
          )}

          {!playgroundResult && !evaluateMutation.isPending ? (
            <Card
              size="compact"
              className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
            >
              <div className="flex items-center justify-between border-b border-[#23304A] bg-[#0E1626] px-5 py-2.5">
                <span className="text-xs font-semibold text-[#F1F5F9]">
                  Evaluation Output
                </span>
                <span className="text-[11px] text-[#64748B]">Waiting for request</span>
              </div>
              <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
                <div className="flex size-11 items-center justify-center rounded-full bg-[#3B82F6]/15 text-[#60A5FA] ring-1 ring-[#3B82F6]/30">
                  <Terminal className="size-5" aria-hidden="true" />
                </div>
                <h2 className="mt-3 text-sm font-semibold text-[#F1F5F9]">
                  Ready to evaluate
                </h2>
                <p className="mt-1 max-w-sm text-xs leading-5 text-[#94A3B8]">
                  Enter a request on the left or pick an example scenario to inspect Recon&apos;s verdict, policy evidence, and next steps.
                </p>
              </div>
            </Card>
          ) : evaluateMutation.isPending ? (
            <Card
              size="compact"
              className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45)]"
            >
              <div className="flex items-center justify-between border-b border-[#23304A] bg-[#0E1626] px-5 py-2.5">
                <span className="text-xs font-semibold text-[#F1F5F9]">
                  Evaluating Request
                </span>
                <span className="text-[11px] text-[#60A5FA]">Running policy checks...</span>
              </div>
              <div className="flex flex-col gap-4 p-5">
                <div className="skeleton-shimmer h-6 w-40 rounded-full" />
                <div className="skeleton-shimmer h-14 w-full rounded-[8px]" />
                <div className="skeleton-shimmer h-24 w-full rounded-[8px]" />
                <div className="skeleton-shimmer h-16 w-full rounded-[8px]" />
              </div>
            </Card>
          ) : (
            playgroundResult && (
              <>
                <Card
                  size="compact"
                  className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
                >
                  {/* Verdict Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#23304A] bg-[#0E1626] px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={playgroundResult.status} />
                      <RiskBadge risk={playgroundResult.risk_level} />
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
                      <span>{formatAbsoluteTime(playgroundResult.time)}</span>
                      <span className="text-[#475569]">·</span>
                      <span className="font-mono text-[#64748B]">
                        {playgroundResult.id.slice(0, 8)}
                      </span>
                    </div>
                  </div>

                  {/* Metadata Strip */}
                  <div className="grid grid-cols-1 divide-y divide-[#1E293B] border-b border-[#23304A] bg-[#0B1120]/60 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    <div className="px-5 py-3">
                      <p className="text-[11px] font-medium text-[#64748B]">
                        Detected Condition / Action
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-[#F1F5F9]">
                        {playgroundResult.detected_action}
                      </p>
                    </div>
                    <div className="px-5 py-3">
                      <p className="text-[11px] font-medium text-[#64748B]">
                        Relevant Policy
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-[#F1F5F9]">
                        {playgroundResult.relevant_policy}
                      </p>
                    </div>
                  </div>

                  {/* Structured Evaluation Body */}
                  <div className="divide-y divide-[#1E293B]">
                    <div className="px-5 py-4">
                      <h3 className="text-[11px] font-semibold tracking-[0.04em] text-[#94A3B8] uppercase">
                        Policy Evidence
                      </h3>
                      {playgroundResult.policy_evidence.length > 0 ? (
                        <ul className="mt-2.5 space-y-2">
                          {playgroundResult.policy_evidence.map((ev, i) => (
                            <li
                              key={i}
                              className={`flex items-start gap-2 rounded-[8px] border px-3 py-2 text-xs leading-5 ${
                                playgroundResult.status === "blocked"
                                  ? "border-[#F43F5E]/30 bg-[#F43F5E]/10 text-[#FDA4AF]"
                                  : "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FCD34D]"
                              }`}
                            >
                              {playgroundResult.status === "blocked" ? (
                                <ShieldAlert
                                  className="mt-0.5 size-3.5 shrink-0 text-[#FB7185]"
                                  aria-hidden="true"
                                />
                              ) : (
                                <AlertTriangle
                                  className="mt-0.5 size-3.5 shrink-0 text-[#FBBF24]"
                                  aria-hidden="true"
                                />
                              )}
                              <span>{ev}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-xs leading-5 text-[#CBD5E1]">
                          {playgroundResult.deterministic_reason}
                        </p>
                      )}

                      {playgroundResult.matched_docs.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-[#64748B]">Sources:</span>
                          {playgroundResult.matched_docs.map((doc) => (
                            <span
                              key={doc}
                              className="rounded-[6px] border border-[#23304A] bg-[#0E1626] px-2 py-0.5 font-mono text-[11px] text-[#CBD5E1]"
                            >
                              {doc}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="px-5 py-4">
                      <h3 className="text-[11px] font-semibold tracking-[0.04em] text-[#94A3B8] uppercase">
                        Explanation
                      </h3>
                      <p className="mt-2 max-w-[68ch] whitespace-pre-wrap text-sm leading-6 text-[#CBD5E1]">
                        {playgroundResult.explanation}
                      </p>
                    </div>

                    <div className="px-5 py-4">
                      <h3 className="text-[11px] font-semibold tracking-[0.04em] text-[#94A3B8] uppercase">
                        Recommended Next Steps
                      </h3>
                      <div className="mt-2.5 rounded-[8px] border border-[#3B82F6]/30 bg-[#3B82F6]/10 p-3.5">
                        <div className="flex items-start gap-2">
                          <CheckCircle2
                            className="mt-0.5 size-4 shrink-0 text-[#60A5FA]"
                            aria-hidden="true"
                          />
                          <p className="text-xs leading-5 font-medium text-[#BFDBFE]">
                            {playgroundResult.recommended_action}
                          </p>
                        </div>
                        {playgroundResult.coaching_questions.length > 0 && (
                          <ul className="mt-2.5 list-disc space-y-1 pl-8 text-xs leading-5 text-[#93C5FD]">
                            {playgroundResult.coaching_questions.map((q, idx) => (
                              <li key={idx}>{q}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Interactive Follow-Up Card */}
                <Card
                  size="compact"
                  className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
                >
                  <div className="flex items-center gap-2 border-b border-[#23304A] bg-[#0E1626] px-5 py-2.5">
                    <Sparkles className="size-3.5 text-[#A5B4FC]" aria-hidden="true" />
                    <span className="text-xs font-semibold text-[#F1F5F9]">
                      Interactive Follow-Up
                    </span>
                  </div>

                  <div className="p-5">
                    <form onSubmit={handleFollowUp} className="flex flex-col gap-2.5 sm:flex-row">
                      <input
                        value={followUpInput}
                        onChange={(e) => setFollowUpInput(e.target.value)}
                        placeholder="Ask a follow-up question..."
                        aria-label="Follow-up question"
                        className="h-9 flex-1 rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:bg-[#0E1626] focus:outline-none"
                      />
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={followUpMutation.isPending || !followUpInput.trim()}
                        className="h-9 rounded-[8px] bg-[#3B82F6] px-4 text-xs font-medium text-white hover:bg-[#2563EB]"
                      >
                        {followUpMutation.isPending ? "Sending..." : "Ask Follow-Up"}
                      </Button>
                    </form>

                    {followUpMutation.isError && (
                      <div className="mt-3">
                        <ErrorState
                          title="Follow-up failed"
                          description={(followUpMutation.error as Error).message}
                          onRetry={() =>
                            followUpMutation.mutate({
                              parent_event_id: playgroundResult.id,
                              prompt: followUpInput.trim(),
                            })
                          }
                          isRetrying={followUpMutation.isPending}
                        />
                      </div>
                    )}

                    {playgroundFollowUpResult && (
                      <div className="mt-4 divide-y divide-[#23304A] overflow-hidden rounded-[8px] border border-[#23304A] bg-[#0E1626]">
                        <div className="p-3.5">
                          <p className="text-[11px] font-semibold tracking-[0.04em] text-[#94A3B8] uppercase">
                            Follow-Up Guidance
                          </p>
                          <p className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-[#E2E8F0]">
                            {playgroundFollowUpResult.explanation}
                          </p>
                        </div>
                        <div className="bg-[#3B82F6]/12 px-3.5 py-2.5 text-xs font-medium text-[#93C5FD]">
                          Next step: {playgroundFollowUpResult.recommended_action}
                        </div>
                      </div>
                    )}
                  </div>
                </Card>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}
