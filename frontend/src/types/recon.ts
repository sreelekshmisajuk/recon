import { z } from "zod";

export type NavPageId =
  | "overview"
  | "decisions"
  | "policies"
  | "playground"
  | "settings"
  | "account";

export const EvaluationStatusSchema = z.enum([
  "allowed",
  "warning",
  "blocked",
  "needs_approval",
]);
export type EvaluationStatus = z.infer<typeof EvaluationStatusSchema>;

export const HealthResponseSchema = z.object({
  ok: z.boolean(),
  provider: z.string(),
  model: z.string(),
  api_configured: z.boolean(),
  masked_api_key: z.string(),
  version: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const DashboardSummarySchema = z.object({
  policy_checks: z.number(),
  warnings: z.number(),
  blocked_actions: z.number(),
  needs_approval: z.number(),
  allowed: z.number(),
  knowledge_sources: z.number(),
  active_policies: z.number(),
  indexed_knowledge_sources: z.number(),
  last_sync_at: z.string().nullable(),
  retrieval_status: z.string(),
});
export type DashboardSummary = z.infer<typeof DashboardSummarySchema>;

export const ActivityItemSchema = z.object({
  id: z.string(),
  time: z.string(),
  request: z.string(),
  source: z.string(),
  identity: z.string().nullable().optional(),
  status: EvaluationStatusSchema,
  raw_decision: z.string(),
  risk_level: z.string(),
  policy_id: z.string().nullable().optional(),
  policy_title: z.string().nullable().optional(),
  detected_action: z.string(),
  retrieved_docs: z.array(z.string()),
  rules_evaluated: z.array(z.string()),
  conflicts_detected: z.array(z.string()),
  deterministic_reason: z.string(),
  llm_explanation: z.string(),
  recommended_action: z.string(),
  coaching_questions: z.array(z.string()),
  layer_triggered: z.string(),
  parent_event_id: z.string().nullable().optional(),
  is_seed: z.boolean().optional(),
});
export const ActivityListSchema = z.array(ActivityItemSchema);
export type ActivityItem = z.infer<typeof ActivityItemSchema>;

export const PolicyRecordSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string(),
  description: z.string(),
  content: z.string(),
  rules: z.array(z.string()),
  source_document: z.string(),
  version: z.string(),
  status: z.enum(["active", "inactive"]),
  updated_at: z.string(),
});
export const PolicyListSchema = z.array(PolicyRecordSchema);
export type PolicyRecord = z.infer<typeof PolicyRecordSchema>;

export const DecisionRecordSchema = z.object({
  id: z.string(),
  time: z.string(),
  request_summary: z.string(),
  applicable_policy: z.string(),
  status: EvaluationStatusSchema,
  deterministic_evaluation: z.string(),
  llm_explanation: z.string(),
  recommended_human_action: z.string(),
  matched_docs: z.array(z.string()),
  conflicts_detected: z.array(z.string()),
  layer: z.string(),
  is_seed: z.boolean().optional(),
});
export const DecisionListSchema = z.array(DecisionRecordSchema);
export type DecisionRecord = z.infer<typeof DecisionRecordSchema>;

export const EvaluationResultSchema = z.object({
  id: z.string(),
  time: z.string(),
  status: EvaluationStatusSchema,
  detected_action: z.string(),
  relevant_policy: z.string(),
  policy_evidence: z.array(z.string()),
  matched_docs: z.array(z.string()),
  risk_level: z.string(),
  explanation: z.string(),
  deterministic_reason: z.string(),
  recommended_action: z.string(),
  coaching_questions: z.array(z.string()),
  parent_event_id: z.string().nullable().optional(),
});
export type EvaluationResult = z.infer<typeof EvaluationResultSchema>;

export const KnowledgeItemSchema = z.object({
  file: z.string(),
  title: z.string(),
  category: z.string(),
  file_type: z.string(),
  indexing_status: z.enum(["indexed", "empty"]),
  updatedAt: z.string(),
});
export const KnowledgeListSchema = z.array(KnowledgeItemSchema);
export type KnowledgeItem = z.infer<typeof KnowledgeItemSchema>;

export const KnowledgePageSchema = KnowledgeItemSchema.extend({
  content: z.string(),
});
export type KnowledgePage = z.infer<typeof KnowledgePageSchema>;

export const McpStatusSchema = z.object({
  server_name: z.string(),
  transport: z.string(),
  connection_status: z.enum(["not_connected", "configured_stdio"]),
  status_label: z.string(),
  command: z.string(),
  args: z.array(z.string()),
  tools_count: z.number(),
  note: z.string(),
});
export type McpStatus = z.infer<typeof McpStatusSchema>;

export const McpToolInfoSchema = z.object({
  name: z.string(),
  description: z.string(),
  input_schema: z.record(z.string(), z.unknown()),
});
export const McpToolsListSchema = z.array(McpToolInfoSchema);
export type McpToolInfo = z.infer<typeof McpToolInfoSchema>;

export const SettingsResponseSchema = z.object({
  workspace_name: z.string(),
  environment: z.string(),
  enforcement_mode: z.enum(["strict", "balanced", "advisory"]),
  warn_behaviour: z.enum(["coach_and_require_ack", "warn_only"]),
  block_behaviour: z.enum(["hard_stop", "escalate_to_oncall"]),
  require_human_approval: z.boolean(),
  llm_provider: z.string(),
  llm_model: z.string(),
  api_configured: z.boolean(),
  masked_api_key: z.string(),
  updated_at: z.string(),
});
export type SettingsResponse = z.infer<typeof SettingsResponseSchema>;

export const TestConnectionSchema = z.object({
  ok: z.boolean(),
  provider: z.string(),
  model: z.string(),
  message: z.string(),
});
export type TestConnectionResponse = z.infer<typeof TestConnectionSchema>;

export const UserPublicSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  created_at: z.string(),
});
export type UserPublic = z.infer<typeof UserPublicSchema>;

export const AuthResponseSchema = z.object({
  token: z.string(),
  user: UserPublicSchema,
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;
