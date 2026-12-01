import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type ActivityQueryParams,
  createKnowledgeDoc,
  createPolicy,
  evaluateFollowUp,
  evaluateRequest,
  fetchActivity,
  fetchCurrentUser,
  fetchDashboardSummary,
  fetchDecisions,
  fetchHealth,
  fetchKnowledge,
  fetchKnowledgePage,
  fetchPolicies,
  fetchSettings,
  loginAccount,
  logoutAccount,
  registerAccount,
  testLlmConnection,
  updatePolicy,
  updateSettings,
  uploadKnowledgeFile,
} from "@/api/recon";
import { AUTH_TOKEN_KEY, getStoredAuthToken } from "@/api/client";

export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    refetchInterval: 10_000,
    staleTime: 5_000,
    retry: 1,
  });
}

export function useDashboardSummary() {
  return useQuery({
    queryKey: ["dashboard", "summary"],
    queryFn: fetchDashboardSummary,
    refetchInterval: 6_000,
    staleTime: 2_000,
  });
}

export function useActivity(params: ActivityQueryParams) {
  return useQuery({
    queryKey: ["activity", params],
    queryFn: () => fetchActivity(params),
    refetchInterval: 6_000,
    staleTime: 2_000,
    placeholderData: keepPreviousData,
  });
}

export function usePolicies() {
  return useQuery({
    queryKey: ["policies"],
    queryFn: fetchPolicies,
    staleTime: 10_000,
  });
}

export function useCreatePolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createPolicy,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["policies"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "summary"] });
    },
  });
}

export function useUpdatePolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof updatePolicy>[1] }) =>
      updatePolicy(id, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["policies"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "summary"] });
    },
  });
}

export function useDecisions() {
  return useQuery({
    queryKey: ["decisions"],
    queryFn: fetchDecisions,
    refetchInterval: 6_000,
    staleTime: 2_000,
    placeholderData: keepPreviousData,
  });
}

export function useEvaluateRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: evaluateRequest,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["dashboard", "summary"] });
      void qc.invalidateQueries({ queryKey: ["activity"] });
      void qc.invalidateQueries({ queryKey: ["decisions"] });
    },
  });
}

export function useEvaluateFollowUp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: evaluateFollowUp,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["dashboard", "summary"] });
      void qc.invalidateQueries({ queryKey: ["activity"] });
      void qc.invalidateQueries({ queryKey: ["decisions"] });
    },
  });
}

export function useKnowledge(search = "") {
  return useQuery({
    queryKey: ["knowledge", "list", search],
    queryFn: () => fetchKnowledge(search),
    staleTime: 10_000,
  });
}

export function useKnowledgePage(file: string | null) {
  return useQuery({
    queryKey: ["knowledge", "page", file],
    queryFn: () => fetchKnowledgePage(file!),
    enabled: Boolean(file),
    staleTime: 10_000,
  });
}

export function useCreateKnowledgeDoc() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createKnowledgeDoc,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["knowledge"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "summary"] });
    },
  });
}

export function useUploadKnowledgeFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: uploadKnowledgeFile,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["knowledge"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "summary"] });
    },
  });
}

export function useCurrentUser() {
  const token = getStoredAuthToken();
  return useQuery({
    queryKey: ["auth", "me", token],
    queryFn: fetchCurrentUser,
    enabled: Boolean(token),
    retry: false,
    staleTime: 60_000,
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: registerAccount,
    onSuccess: (res) => {
      window.localStorage.setItem(AUTH_TOKEN_KEY, res.token);
      void qc.invalidateQueries({ queryKey: ["auth"] });
    },
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: loginAccount,
    onSuccess: (res) => {
      window.localStorage.setItem(AUTH_TOKEN_KEY, res.token);
      void qc.invalidateQueries({ queryKey: ["auth"] });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: logoutAccount,
    onSettled: () => {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
      void qc.invalidateQueries({ queryKey: ["auth"] });
    },
  });
}

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: fetchSettings,
    staleTime: 10_000,
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateSettings,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["settings"] });
      void qc.invalidateQueries({ queryKey: ["health"] });
    },
  });
}

export function useTestLlmConnection() {
  return useMutation({
    mutationFn: testLlmConnection,
  });
}
