import { CheckCircle2, KeyRound, Save, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorState } from "@/components/ErrorState";
import { TableSkeleton } from "@/components/Skeletons";
import { Button } from "@/components/motion/button/base";
import { Card } from "@/components/motion/card";
import {
  useSettings,
  useTestLlmConnection,
  useUpdateSettings,
} from "@/hooks/useReconQueries";

export function SettingsPage() {
  const settingsQuery = useSettings();
  const updateMutation = useUpdateSettings();
  const testMutation = useTestLlmConnection();

  const [workspaceName, setWorkspaceName] = useState("Northwind");
  const [environment, setEnvironment] = useState("Development");
  const [llmModel, setLlmModel] = useState("gemini-3-flash-preview");
  const [enforcementMode, setEnforcementMode] = useState<"strict" | "balanced" | "advisory">(
    "balanced",
  );
  const [warnBehaviour, setWarnBehaviour] = useState<"coach_and_require_ack" | "warn_only">(
    "coach_and_require_ack",
  );
  const [blockBehaviour, setBlockBehaviour] = useState<"hard_stop" | "escalate_to_oncall">(
    "hard_stop",
  );
  const [requireHumanApproval, setRequireHumanApproval] = useState(true);

  useEffect(() => {
    if (!settingsQuery.data) return;
    setWorkspaceName(settingsQuery.data.workspace_name);
    setEnvironment(settingsQuery.data.environment);
    setLlmModel(settingsQuery.data.llm_model);
    setEnforcementMode(settingsQuery.data.enforcement_mode);
    setWarnBehaviour(settingsQuery.data.warn_behaviour);
    setBlockBehaviour(settingsQuery.data.block_behaviour);
    setRequireHumanApproval(settingsQuery.data.require_human_approval);
  }, [settingsQuery.data]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate({
      workspace_name: workspaceName.trim() || "Northwind",
      environment: environment.trim() || "Development",
      llm_model: llmModel,
      enforcement_mode: enforcementMode,
      warn_behaviour: warnBehaviour,
      block_behaviour: blockBehaviour,
      require_human_approval: requireHumanApproval,
    });
  };

  return (
    <form onSubmit={handleSave} className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 border-b border-[#1E293B] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[#F8FAFC]">
            Settings
          </h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">
            Configure workspace details, AI model preferences, and policy enforcement rules.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {updateMutation.isSuccess && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#34D399]">
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              <span>Saved</span>
            </span>
          )}
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={updateMutation.isPending || (settingsQuery.isPending && !settingsQuery.data)}
            className="h-9 rounded-[8px] bg-[#3B82F6] px-4 text-xs font-medium text-white shadow-[0_1px_2px_rgba(37,99,235,0.4)] hover:bg-[#2563EB]"
          >
            <Save className="size-3.5" aria-hidden="true" />
            <span>{updateMutation.isPending ? "Saving..." : "Save Settings"}</span>
          </Button>
        </div>
      </div>

      {settingsQuery.isError && (
        <ErrorState
          onRetry={() => void settingsQuery.refetch()}
          isRetrying={settingsQuery.isFetching}
        />
      )}

      {settingsQuery.isPending && !settingsQuery.data ? (
        <TableSkeleton rows={4} />
      ) : (
        <div className="flex flex-col divide-y divide-[#1E293B]">
          {/* Section 1: Workspace */}
          <section className="grid grid-cols-1 gap-5 pb-7 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 className="text-sm font-semibold text-[#F8FAFC]">Workspace</h2>
              <p className="mt-1 text-xs leading-5 text-[#94A3B8]">
                Organization display name and environment shown in navigation and evaluation logs.
              </p>
            </div>

            <div className="lg:col-span-8">
              <Card
                size="compact"
                className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
              >
                <div className="divide-y divide-[#1E293B]">
                  <div className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-3 sm:items-center sm:gap-4">
                    <label
                      htmlFor="settings-workspace-name"
                      className="text-xs font-medium text-[#CBD5E1]"
                    >
                      Workspace name
                    </label>
                    <input
                      id="settings-workspace-name"
                      value={workspaceName}
                      onChange={(e) => setWorkspaceName(e.target.value)}
                      className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] focus:border-[#3B82F6] focus:outline-none sm:col-span-2"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-3 sm:items-center sm:gap-4">
                    <label
                      htmlFor="settings-environment"
                      className="text-xs font-medium text-[#CBD5E1]"
                    >
                      Environment
                    </label>
                    <select
                      id="settings-environment"
                      value={environment}
                      onChange={(e) => setEnvironment(e.target.value)}
                      className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] focus:border-[#3B82F6] focus:outline-none sm:col-span-2"
                    >
                      <option value="Development">Development</option>
                      <option value="Staging">Staging</option>
                      <option value="Production">Production</option>
                    </select>
                  </div>
                </div>
              </Card>
            </div>
          </section>

          {/* Section 2: AI Provider */}
          <section className="grid grid-cols-1 gap-5 py-7 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 className="text-sm font-semibold text-[#F8FAFC]">AI Provider</h2>
              <p className="mt-1 text-xs leading-5 text-[#94A3B8]">
                Choose the model used for policy explanations and verify server-managed credentials.
              </p>
            </div>

            <div className="lg:col-span-8">
              <Card
                size="compact"
                className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#23304A] bg-[#0E1626] px-5 py-3">
                  <div className="flex items-center gap-2">
                    <KeyRound className="size-3.5 text-[#34D399]" aria-hidden="true" />
                    <span className="text-xs font-medium text-[#E2E8F0]">
                      {settingsQuery.data?.api_configured
                        ? `Credential configured (${settingsQuery.data.masked_api_key})`
                        : "Server credential not configured"}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={testMutation.isPending}
                    onClick={() => testMutation.mutate()}
                    className="h-8 rounded-[8px] border border-[#23304A] bg-[#141E30] px-3 text-xs font-medium text-[#E2E8F0] hover:border-[#334566] hover:bg-[#1A2740]"
                  >
                    {testMutation.isPending ? "Testing..." : "Test Connection"}
                  </Button>
                </div>

                <div className="divide-y divide-[#1E293B]">
                  <div className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-3 sm:items-center sm:gap-4">
                    <span className="text-xs font-medium text-[#CBD5E1]">Provider</span>
                    <div className="flex h-9 items-center rounded-[8px] border border-[#23304A] bg-[#0E1626] px-3 text-xs font-medium text-[#E2E8F0] sm:col-span-2">
                      {settingsQuery.data?.llm_provider ?? "Google Gemini"}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-3 sm:items-center sm:gap-4">
                    <label
                      htmlFor="settings-llm-model"
                      className="text-xs font-medium text-[#CBD5E1]"
                    >
                      Active model
                    </label>
                    <select
                      id="settings-llm-model"
                      value={llmModel}
                      onChange={(e) => setLlmModel(e.target.value)}
                      className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] focus:border-[#3B82F6] focus:outline-none sm:col-span-2"
                    >
                      <option value="gemini-3-flash-preview">gemini-3-flash-preview</option>
                      <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                      <option value="gemini-flash-latest">gemini-flash-latest</option>
                      <option value="gemini-3.1-pro-preview">gemini-3.1-pro-preview</option>
                    </select>
                  </div>
                </div>

                {testMutation.data && (
                  <div
                    className={`flex items-center gap-2 border-t px-5 py-3 text-xs ${
                      testMutation.data.ok
                        ? "border-[#10B981]/30 bg-[#10B981]/12 text-[#34D399]"
                        : "border-[#F43F5E]/30 bg-[#F43F5E]/12 text-[#FB7185]"
                    }`}
                  >
                    {testMutation.data.ok ? (
                      <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="size-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{testMutation.data.message}</span>
                  </div>
                )}
              </Card>
            </div>
          </section>

          {/* Section 3: Policy Enforcement */}
          <section className="grid grid-cols-1 gap-5 pt-7 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <h2 className="text-sm font-semibold text-[#F8FAFC]">Policy Enforcement</h2>
              <p className="mt-1 text-xs leading-5 text-[#94A3B8]">
                Control how Recon enforces Tier-1 violations, policy warnings, and release gates.
              </p>
            </div>

            <div className="lg:col-span-8">
              <Card
                size="compact"
                className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
              >
                <div className="divide-y divide-[#1E293B]">
                  <div className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-3 sm:items-center sm:gap-4">
                    <label
                      htmlFor="settings-enforcement"
                      className="text-xs font-medium text-[#CBD5E1]"
                    >
                      Enforcement mode
                    </label>
                    <select
                      id="settings-enforcement"
                      value={enforcementMode}
                      onChange={(e) =>
                        setEnforcementMode(e.target.value as typeof enforcementMode)
                      }
                      className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] focus:border-[#3B82F6] focus:outline-none sm:col-span-2"
                    >
                      <option value="strict">Strict (block violations)</option>
                      <option value="balanced">Balanced (block Tier-1, warn others)</option>
                      <option value="advisory">Advisory (warn only)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-3 sm:items-center sm:gap-4">
                    <label
                      htmlFor="settings-warn"
                      className="text-xs font-medium text-[#CBD5E1]"
                    >
                      Warning behaviour
                    </label>
                    <select
                      id="settings-warn"
                      value={warnBehaviour}
                      onChange={(e) =>
                        setWarnBehaviour(e.target.value as typeof warnBehaviour)
                      }
                      className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] focus:border-[#3B82F6] focus:outline-none sm:col-span-2"
                    >
                      <option value="coach_and_require_ack">Coach &amp; require approval</option>
                      <option value="warn_only">Warn only</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-3 sm:items-center sm:gap-4">
                    <label
                      htmlFor="settings-block"
                      className="text-xs font-medium text-[#CBD5E1]"
                    >
                      Block behaviour
                    </label>
                    <select
                      id="settings-block"
                      value={blockBehaviour}
                      onChange={(e) =>
                        setBlockBehaviour(e.target.value as typeof blockBehaviour)
                      }
                      className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] focus:border-[#3B82F6] focus:outline-none sm:col-span-2"
                    >
                      <option value="hard_stop">Hard stop with explanation</option>
                      <option value="escalate_to_oncall">Escalate to primary on-call</option>
                    </select>
                  </div>

                  <label className="flex cursor-pointer items-start gap-3 px-5 py-4 transition-colors hover:bg-[#1A2740]">
                    <input
                      type="checkbox"
                      checked={requireHumanApproval}
                      onChange={(e) => setRequireHumanApproval(e.target.checked)}
                      className="mt-0.5 size-4 rounded border-[#334566] accent-[#3B82F6]"
                    />
                    <span className="flex flex-col gap-0.5">
                      <span className="text-xs font-medium text-[#F1F5F9]">
                        Require explicit human approval on Friday releases and policy warnings
                      </span>
                      <span className="text-[11px] text-[#94A3B8]">
                        Holds flagged evaluations in the Decisions queue until reviewed.
                      </span>
                    </span>
                  </label>
                </div>
              </Card>
            </div>
          </section>
        </div>
      )}
    </form>
  );
}
