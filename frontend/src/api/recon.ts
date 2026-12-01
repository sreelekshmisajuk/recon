import { apiRequest } from "@/api/client";
import { z } from "zod";
import {
  ActivityItemSchema,
  ActivityListSchema,
  AuthResponseSchema,
  DashboardSummarySchema,
  DecisionListSchema,
  EvaluationResultSchema,
  HealthResponseSchema,
  KnowledgeItemSchema,
  KnowledgeListSchema,
  KnowledgePageSchema,
  PolicyListSchema,
  PolicyRecordSchema,
  SettingsResponseSchema,
  TestConnectionSchema,
  UserPublicSchema,
  type ActivityItem,
  type AuthResponse,
  type DashboardSummary,
  type DecisionRecord,
  type EvaluationResult,
  type HealthResponse,
  type KnowledgeItem,
  type KnowledgePage,
  type PolicyRecord,
  type SettingsResponse,
  type TestConnectionResponse,
  type UserPublic,
} from "@/types/recon";

export function fetchHealth(): Promise<HealthResponse> {
  return apiRequest("/api/health", HealthResponseSchema);
}

export function fetchDashboardSummary(): Promise<DashboardSummary> {
  return apiRequest("/api/dashboard/summary", DashboardSummarySchema);
}

export interface ActivityQueryParams {
  search?: string;
  status?: string;
  policy?: string;
  date?: string;
  sort?: "newest" | "oldest";
}

export function fetchActivity(params: ActivityQueryParams = {}): Promise<ActivityItem[]> {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.status && params.status !== "all") qs.set("status", params.status);
  if (params.policy && params.policy !== "all") qs.set("policy", params.policy);
  if (params.date) qs.set("date", params.date);
  if (params.sort) qs.set("sort", params.sort);
  const queryStr = qs.toString();
  return apiRequest(
    `/api/activity${queryStr ? `?${queryStr}` : ""}`,
    ActivityListSchema,
  );
}

export function fetchActivityDetail(id: string): Promise<ActivityItem> {
  return apiRequest(`/api/activity/${encodeURIComponent(id)}`, ActivityItemSchema);
}

export function fetchPolicies(): Promise<PolicyRecord[]> {
  return apiRequest("/api/policies", PolicyListSchema);
}

export function createPolicy(payload: {
  title: string;
  category: string;
  description: string;
  content: string;
  rules: string[];
  source_document: string;
  version: string;
  status: "active" | "inactive";
}): Promise<PolicyRecord> {
  return apiRequest("/api/policies", PolicyRecordSchema, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updatePolicy(
  id: string,
  payload: Partial<Omit<PolicyRecord, "id" | "updated_at">>,
): Promise<PolicyRecord> {
  return apiRequest(`/api/policies/${encodeURIComponent(id)}`, PolicyRecordSchema, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchDecisions(): Promise<DecisionRecord[]> {
  return apiRequest("/api/decisions", DecisionListSchema);
}

export function evaluateRequest(payload: {
  prompt: string;
  source?: string;
  service?: string;
  day_of_week?: string;
  hour_24?: number;
  has_on_call_signoff?: boolean;
}): Promise<EvaluationResult> {
  return apiRequest("/api/evaluate", EvaluationResultSchema, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function evaluateFollowUp(payload: {
  parent_event_id: string;
  prompt: string;
}): Promise<EvaluationResult> {
  return apiRequest("/api/evaluate/follow-up", EvaluationResultSchema, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchKnowledge(search = ""): Promise<KnowledgeItem[]> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiRequest(`/api/knowledge${qs}`, KnowledgeListSchema);
}

export function fetchKnowledgePage(file: string): Promise<KnowledgePage> {
  return apiRequest(`/api/knowledge/${encodeURIComponent(file)}`, KnowledgePageSchema);
}

export function createKnowledgeDoc(payload: {
  file: string;
  content: string;
}): Promise<KnowledgeItem> {
  return apiRequest("/api/knowledge", KnowledgeItemSchema, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function uploadKnowledgeFile(file: File): Promise<KnowledgeItem> {
  const form = new FormData();
  form.append("file", file);
  return apiRequest("/api/knowledge/upload", KnowledgeItemSchema, {
    method: "POST",
    body: form,
  });
}

export function registerAccount(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return apiRequest("/api/auth/register", AuthResponseSchema, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function loginAccount(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return apiRequest("/api/auth/login", AuthResponseSchema, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchCurrentUser(): Promise<UserPublic> {
  return apiRequest("/api/auth/me", UserPublicSchema);
}

export function logoutAccount(): Promise<{ ok: boolean }> {
  return apiRequest("/api/auth/logout", z.object({ ok: z.boolean() }), {
    method: "POST",
  });
}

export function fetchSettings(): Promise<SettingsResponse> {
  return apiRequest("/api/settings", SettingsResponseSchema);
}

export function updateSettings(payload: {
  workspace_name?: string;
  environment?: string;
  enforcement_mode?: "strict" | "balanced" | "advisory";
  warn_behaviour?: "coach_and_require_ack" | "warn_only";
  block_behaviour?: "hard_stop" | "escalate_to_oncall";
  require_human_approval?: boolean;
  llm_model?: string;
}): Promise<SettingsResponse> {
  return apiRequest("/api/settings", SettingsResponseSchema, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function testLlmConnection(): Promise<TestConnectionResponse> {
  return apiRequest("/api/settings/test-connection", TestConnectionSchema, {
    method: "POST",
  });
}
