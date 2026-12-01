import { create } from "zustand";
import type { EvaluationResult, EvaluationStatus, NavPageId } from "@/types/recon";

export type DecisionsFilter = "all" | EvaluationStatus;
export type PolicyCenterTab = "policies" | "docs";

interface UIState {
  activePage: NavPageId;
  sidebarCollapsed: boolean;
  mobileDrawerOpen: boolean;
  globalSearch: string;
  selectedActivityId: string | null;
  selectedPolicyId: string | null;
  selectedDecisionId: string | null;
  selectedKnowledgeFile: string | null;
  decisionsFilter: DecisionsFilter;
  policyCenterTab: PolicyCenterTab;
  playgroundInput: string;
  playgroundResult: EvaluationResult | null;
  playgroundFollowUpResult: EvaluationResult | null;

  setActivePage: (page: NavPageId) => void;
  toggleSidebarCollapsed: () => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setGlobalSearch: (search: string) => void;
  setSelectedActivityId: (id: string | null) => void;
  setSelectedPolicyId: (id: string | null) => void;
  setSelectedDecisionId: (id: string | null) => void;
  setSelectedKnowledgeFile: (file: string | null) => void;
  setDecisionsFilter: (filter: DecisionsFilter) => void;
  setPolicyCenterTab: (tab: PolicyCenterTab) => void;
  setPlaygroundInput: (text: string) => void;
  setPlaygroundResult: (res: EvaluationResult | null) => void;
  setPlaygroundFollowUpResult: (res: EvaluationResult | null) => void;
}

export const useUIStore = create<UIState>((set) => ({
  activePage: "overview",
  sidebarCollapsed: false,
  mobileDrawerOpen: false,
  globalSearch: "",
  selectedActivityId: null,
  selectedPolicyId: null,
  selectedDecisionId: null,
  selectedKnowledgeFile: null,
  decisionsFilter: "all",
  policyCenterTab: "policies",
  playgroundInput: "",
  playgroundResult: null,
  playgroundFollowUpResult: null,

  setActivePage: (activePage) => set({ activePage }),
  toggleSidebarCollapsed: () =>
    set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setMobileDrawerOpen: (mobileDrawerOpen) => set({ mobileDrawerOpen }),
  setGlobalSearch: (globalSearch) => set({ globalSearch }),
  setSelectedActivityId: (selectedActivityId) => set({ selectedActivityId }),
  setSelectedPolicyId: (selectedPolicyId) => set({ selectedPolicyId }),
  setSelectedDecisionId: (selectedDecisionId) => set({ selectedDecisionId }),
  setSelectedKnowledgeFile: (selectedKnowledgeFile) =>
    set({ selectedKnowledgeFile }),
  setDecisionsFilter: (decisionsFilter) => set({ decisionsFilter }),
  setPolicyCenterTab: (policyCenterTab) => set({ policyCenterTab }),
  setPlaygroundInput: (playgroundInput) => set({ playgroundInput }),
  setPlaygroundResult: (playgroundResult) => set({ playgroundResult }),
  setPlaygroundFollowUpResult: (playgroundFollowUpResult) =>
    set({ playgroundFollowUpResult }),
}));
