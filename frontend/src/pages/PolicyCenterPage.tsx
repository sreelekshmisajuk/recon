import {
  ArrowLeft,
  BookOpen,
  FilePlus2,
  FileText,
  Pencil,
  Plus,
  Search,
  Shield,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { TableSkeleton } from "@/components/Skeletons";
import { Button } from "@/components/motion/button/base";
import { Card } from "@/components/motion/card";
import {
  useCreateKnowledgeDoc,
  useCreatePolicy,
  useKnowledge,
  useKnowledgePage,
  usePolicies,
  useUpdatePolicy,
  useUploadKnowledgeFile,
} from "@/hooks/useReconQueries";
import { formatDateShort } from "@/lib/formatters";
import { useUIStore } from "@/store/ui";
import type { KnowledgeItem, PolicyRecord } from "@/types/recon";

export function PolicyCenterPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  // Policies state
  const policiesQuery = usePolicies();
  const createPolicyMutation = useCreatePolicy();
  const updatePolicyMutation = useUpdatePolicy();
  const {
    selectedPolicyId,
    setSelectedPolicyId,
    selectedKnowledgeFile,
    setSelectedKnowledgeFile,
    policyCenterTab: sectionTab,
    setPolicyCenterTab: setSectionTab,
  } = useUIStore();

  const [formMode, setFormMode] = useState<"closed" | "create" | "edit">("closed");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Engineering");
  const [description, setDescription] = useState("");
  const [content, setContent] = useState("");
  const [rulesText, setRulesText] = useState("");
  const [sourceDocument, setSourceDocument] = useState("custom-policy.md");
  const [version, setVersion] = useState("1.0");

  // Knowledge Docs state
  const docsQuery = useKnowledge("");
  const docs = docsQuery.data ?? [];
  const createDocMutation = useCreateKnowledgeDoc();
  const uploadDocMutation = useUploadKnowledgeFile();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newDocContent, setNewDocContent] = useState("");

  const policies = policiesQuery.data ?? [];

  const filteredPolicies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return policies.filter((pol) => {
      if (statusFilter !== "all" && pol.status !== statusFilter) return false;
      if (!q) return true;
      return (
        pol.title.toLowerCase().includes(q) ||
        pol.category.toLowerCase().includes(q) ||
        pol.description.toLowerCase().includes(q) ||
        pol.source_document.toLowerCase().includes(q) ||
        pol.rules.some((r) => r.toLowerCase().includes(q))
      );
    });
  }, [policies, searchQuery, statusFilter]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter(
      (doc) =>
        doc.title.toLowerCase().includes(q) ||
        doc.file.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q),
    );
  }, [docs, searchQuery]);

  const selectedPolicy: PolicyRecord | null =
    filteredPolicies.find((p) => p.id === selectedPolicyId) ??
    filteredPolicies[0] ??
    policies.find((p) => p.id === selectedPolicyId) ??
    null;

  const activeDocFile =
    filteredDocs.find((d) => d.file === selectedKnowledgeFile)?.file ??
    filteredDocs[0]?.file ??
    selectedKnowledgeFile ??
    docs[0]?.file ??
    null;

  const pageQuery = useKnowledgePage(sectionTab === "docs" ? activeDocFile : null);

  const activeCount = useMemo(
    () => policies.filter((p) => p.status === "active").length,
    [policies],
  );
  const inactiveCount = policies.length - activeCount;

  const openCreateForm = () => {
    setFormMode("create");
    setTitle("");
    setCategory("Engineering");
    setDescription("");
    setContent("");
    setRulesText("");
    setSourceDocument("custom-policy.md");
    setVersion("1.0");
  };

  const openEditForm = (pol: PolicyRecord) => {
    setFormMode("edit");
    setTitle(pol.title);
    setCategory(pol.category);
    setDescription(pol.description);
    setContent(pol.content);
    setRulesText(pol.rules.join("\n"));
    setSourceDocument(pol.source_document);
    setVersion(pol.version);
  };

  const handleSubmitPolicy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    const parsedRules = rulesText
      .split("\n")
      .map((r) => r.trim())
      .filter(Boolean);

    if (formMode === "edit" && selectedPolicy) {
      updatePolicyMutation.mutate(
        {
          id: selectedPolicy.id,
          payload: {
            title: title.trim(),
            category: category.trim() || "Engineering",
            description: description.trim() || title.trim(),
            content: content.trim(),
            rules: parsedRules,
            source_document: sourceDocument.trim() || "custom-policy.md",
            version: version.trim() || selectedPolicy.version,
          },
        },
        { onSuccess: () => setFormMode("closed") },
      );
      return;
    }

    createPolicyMutation.mutate(
      {
        title: title.trim(),
        category: category.trim() || "Engineering",
        description: description.trim() || title.trim(),
        content: content.trim(),
        rules: parsedRules,
        source_document: sourceDocument.trim() || "custom-policy.md",
        version: version.trim() || "1.0",
        status: "active",
      },
      {
        onSuccess: (created) => {
          setSelectedPolicyId(created.id);
          setMobileDetailOpen(true);
          setFormMode("closed");
        },
      },
    );
  };

  const handleAddMarkdown = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFileName.trim() || !newDocContent.trim()) return;
    createDocMutation.mutate(
      { file: newFileName.trim(), content: newDocContent },
      {
        onSuccess: (created) => {
          setShowAddDoc(false);
          setNewFileName("");
          setNewDocContent("");
          setSelectedKnowledgeFile(created.file);
          setMobileDetailOpen(true);
        },
      },
    );
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    uploadDocMutation.mutate(file, {
      onSuccess: (created) => {
        setSelectedKnowledgeFile(created.file);
        setMobileDetailOpen(true);
      },
    });
    e.target.value = "";
  };

  const handlePolicyListKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>,
    items: PolicyRecord[],
    currentId: string | undefined,
  ) => {
    if (items.length === 0) return;
    const currentIndex = items.findIndex((item) => item.id === currentId);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = items[(currentIndex + 1) % items.length];
      setSelectedPolicyId(next.id);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = items[(currentIndex - 1 + items.length) % items.length];
      setSelectedPolicyId(prev.id);
    }
  };

  const handleDocListKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>,
    items: KnowledgeItem[],
    currentFile: string | null,
  ) => {
    if (items.length === 0) return;
    const currentIndex = items.findIndex((item) => item.file === currentFile);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = items[(currentIndex + 1) % items.length];
      setSelectedKnowledgeFile(next.file);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = items[(currentIndex - 1 + items.length) % items.length];
      setSelectedKnowledgeFile(prev.file);
    }
  };

  const switchSection = (tab: "policies" | "docs") => {
    setSectionTab(tab);
    setSearchQuery("");
    setMobileDetailOpen(false);
    setFormMode("closed");
    setShowAddDoc(false);
  };

  const isSavingPolicy = createPolicyMutation.isPending || updatePolicyMutation.isPending;
  const activeDocMeta = docs.find((d) => d.file === activeDocFile);

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 border-b border-[#1E293B] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[24px] leading-[32px] font-semibold tracking-[-0.02em] text-[#F8FAFC]">
            Policy Center
          </h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">
            Manage the rules and Northwind knowledge pages that govern AI-assisted work.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex h-9 items-center rounded-[8px] border border-[#23304A] bg-[#141E30] p-0.5">
            <button
              type="button"
              onClick={() => switchSection("policies")}
              className={`rounded-[6px] px-3 py-1 text-xs font-medium transition-colors ${
                sectionTab === "policies"
                  ? "bg-[#3B82F6] text-white"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]"
              }`}
            >
              Policies ({policies.length})
            </button>
            <button
              type="button"
              onClick={() => switchSection("docs")}
              className={`rounded-[6px] px-3 py-1 text-xs font-medium transition-colors ${
                sectionTab === "docs"
                  ? "bg-[#3B82F6] text-white"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]"
              }`}
            >
              Knowledge Docs ({docs.length})
            </button>
          </div>

          {sectionTab === "policies" ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => (formMode === "create" ? setFormMode("closed") : openCreateForm())}
              className="h-9 rounded-[8px] bg-[#3B82F6] px-3.5 text-xs font-medium text-white hover:bg-[#2563EB]"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>Add Policy</span>
            </Button>
          ) : (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".md,.txt,.json"
                onChange={handleFileUpload}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadDocMutation.isPending}
                className="h-9 rounded-[8px] border border-[#23304A] bg-[#141E30] px-3 text-xs font-medium text-[#E2E8F0] hover:border-[#334566] hover:bg-[#1A2740]"
              >
                <Upload className="size-3.5" aria-hidden="true" />
                <span>Upload</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setShowAddDoc((v) => !v)}
                className="h-9 rounded-[8px] bg-[#3B82F6] px-3 text-xs font-medium text-white hover:bg-[#2563EB]"
              >
                <FilePlus2 className="size-3.5" aria-hidden="true" />
                <span>Add Markdown</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 rounded-[10px] border border-[#23304A] bg-[#141E30] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              sectionTab === "policies"
                ? "Search policies, categories, or rules..."
                : "Search documents by title, filename, or category..."
            }
            className="h-8 w-full rounded-[6px] border border-[#23304A] bg-[#0B1120] pr-7 pl-8 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:bg-[#0E1626] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 -translate-y-1/2 text-[#64748B] hover:text-[#E2E8F0]"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {sectionTab === "policies" ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "all", label: "All", count: policies.length },
                { key: "active", label: "Active", count: activeCount },
                { key: "inactive", label: "Inactive", count: inactiveCount },
              ] as const
            ).map((item) => {
              const active = statusFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setStatusFilter(item.key)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#3B82F6]/15 text-[#93C5FD] ring-1 ring-[#3B82F6]/30"
                      : "text-[#94A3B8] hover:bg-[#1A2740] hover:text-[#E2E8F0]"
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="text-[11px] tabular-nums opacity-80">{item.count}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <span className="text-xs text-[#94A3B8] tabular-nums">
            Showing {filteredDocs.length} of {docs.length} workspace files
          </span>
        )}
      </div>

      {sectionTab === "policies" ? (
        <>
          {/* Create / Edit Policy Drawer Card */}
          {formMode !== "closed" && (
            <Card
              size="compact"
              className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45)]"
            >
              <div className="flex items-center justify-between border-b border-[#23304A] bg-[#0E1626] px-5 py-3">
                <div className="flex items-center gap-2">
                  <Shield className="size-4 text-[#60A5FA]" aria-hidden="true" />
                  <h2 className="text-xs font-semibold tracking-[0.01em] text-[#F1F5F9]">
                    {formMode === "edit" ? "Edit Governance Policy" : "Create Governance Policy"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setFormMode("closed")}
                  className="rounded-[6px] p-1 text-[#94A3B8] hover:bg-[#1A2740] hover:text-[#F8FAFC]"
                  aria-label="Close form"
                >
                  <X className="size-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitPolicy} className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                    Policy Title
                  </label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Production Deploy Freeze Policy"
                    className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                      Category
                    </label>
                    <input
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder="Release, Security..."
                      className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                      Version
                    </label>
                    <input
                      value={version}
                      onChange={(e) => setVersion(e.target.value)}
                      placeholder="1.0"
                      className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                    Short Summary
                  </label>
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="One-sentence summary of what this policy governs"
                    className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                    Source Document
                  </label>
                  <input
                    value={sourceDocument}
                    onChange={(e) => setSourceDocument(e.target.value)}
                    placeholder="release-policy.md"
                    className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 font-mono text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                    Policy Guidance
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Full policy guidance evaluated by Recon..."
                    className="w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 py-2 text-xs leading-relaxed text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                    Enforced Rules (one rule per line)
                  </label>
                  <textarea
                    rows={3}
                    value={rulesText}
                    onChange={(e) => setRulesText(e.target.value)}
                    placeholder={"Block Friday production releases\nRequire change ticket for infra edits"}
                    className="w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 py-2 text-xs leading-relaxed text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 border-t border-[#1E293B] pt-3 sm:col-span-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFormMode("closed")}
                    className="h-8 rounded-[8px] border border-[#23304A] bg-[#0E1626] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#1A2740]"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={isSavingPolicy}
                    className="h-8 rounded-[8px] bg-[#3B82F6] px-4 text-xs font-medium text-white hover:bg-[#2563EB]"
                  >
                    {isSavingPolicy
                      ? "Saving..."
                      : formMode === "edit"
                        ? "Save Changes"
                        : "Create Policy"}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {policiesQuery.isLoading ? (
            <TableSkeleton rows={5} />
          ) : policiesQuery.isError ? (
            <ErrorState
              title="Could not load policies"
              isRetrying={policiesQuery.isFetching}
              onRetry={() => policiesQuery.refetch()}
            />
          ) : filteredPolicies.length === 0 ? (
            <EmptyState
              Icon={Shield}
              title={policies.length === 0 ? "No policies configured" : "No matching policies"}
              description={
                policies.length === 0
                  ? "Add a Northwind governance rule so Recon can enforce it across developer tools."
                  : "Try clearing the search query or switching the status filter."
              }
            />
          ) : (
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              {/* Left Master Policy List */}
              <div
                className={`lg:col-span-5 ${mobileDetailOpen ? "hidden lg:block" : "block"}`}
              >
                <Card
                  size="compact"
                  className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45)]"
                >
                  <div className="flex items-center justify-between border-b border-[#23304A] bg-[#0E1626] px-4 py-2.5">
                    <span className="text-xs font-semibold text-[#F1F5F9]">
                      Policies ({filteredPolicies.length})
                    </span>
                    <span className="text-[11px] font-medium text-[#94A3B8] tabular-nums">
                      {activeCount} active
                    </span>
                  </div>

                  <div
                    role="listbox"
                    aria-label="Governance policies"
                    tabIndex={0}
                    onKeyDown={(e) =>
                      handlePolicyListKeyDown(e, filteredPolicies, selectedPolicy?.id)
                    }
                    className="divide-y divide-[#1E293B] focus:outline-none"
                  >
                    {filteredPolicies.map((pol) => {
                      const isSelected = selectedPolicy?.id === pol.id;
                      return (
                        <button
                          key={pol.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            setSelectedPolicyId(pol.id);
                            setMobileDetailOpen(true);
                          }}
                          className={`relative flex w-full flex-col gap-1.5 px-4 py-3.5 text-left transition-colors ${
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
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate text-[11px] font-medium text-[#93C5FD]">
                                {pol.category}
                              </span>
                              <span className="text-[#475569]">·</span>
                              <span className="font-mono text-[11px] text-[#64748B]">
                                v{pol.version}
                              </span>
                            </div>

                            <span
                              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                pol.status === "active"
                                  ? "border-[#10B981]/30 bg-[#10B981]/12 text-[#34D399]"
                                  : "border-[#334566] bg-[#1E293B] text-[#94A3B8]"
                              }`}
                            >
                              <span
                                className={`size-1.5 rounded-full ${
                                  pol.status === "active" ? "bg-[#10B981]" : "bg-[#64748B]"
                                }`}
                              />
                              {pol.status === "active" ? "Active" : "Inactive"}
                            </span>
                          </div>

                          <p className="text-sm leading-snug font-semibold text-[#F1F5F9]">
                            {pol.title}
                          </p>
                          <p className="line-clamp-1 text-xs text-[#94A3B8]">
                            {pol.description}
                          </p>

                          <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                            <span className="tabular-nums">
                              {pol.rules.length} {pol.rules.length === 1 ? "rule" : "rules"}
                            </span>
                            <span className="truncate font-mono text-[#94A3B8]">
                              {pol.source_document}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </Card>
              </div>

              {/* Right Policy Detail Panel */}
              <div
                className={`lg:col-span-7 ${mobileDetailOpen ? "block" : "hidden lg:block"}`}
              >
                {selectedPolicy ? (
                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      onClick={() => setMobileDetailOpen(false)}
                      className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] lg:hidden"
                    >
                      <ArrowLeft className="size-3.5" aria-hidden="true" />
                      <span>Back to policies</span>
                    </button>

                    <Card
                      size="compact"
                      className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
                    >
                      {/* Header */}
                      <div className="flex flex-col gap-3 border-b border-[#23304A] bg-[#0E1626] px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                selectedPolicy.status === "active"
                                  ? "border-[#10B981]/30 bg-[#10B981]/12 text-[#34D399]"
                                  : "border-[#334566] bg-[#1E293B] text-[#94A3B8]"
                              }`}
                            >
                              <span
                                className={`size-1.5 rounded-full ${
                                  selectedPolicy.status === "active"
                                    ? "bg-[#10B981]"
                                    : "bg-[#64748B]"
                                }`}
                              />
                              {selectedPolicy.status === "active" ? "Active" : "Inactive"}
                            </span>
                            <span className="text-xs font-medium text-[#93C5FD]">
                              {selectedPolicy.category}
                            </span>
                            <span className="text-[#475569]">·</span>
                            <span className="font-mono text-xs text-[#94A3B8]">
                              v{selectedPolicy.version}
                            </span>
                          </div>

                          <h2 className="mt-2 text-[18px] leading-6 font-semibold tracking-[-0.015em] text-[#F8FAFC]">
                            {selectedPolicy.title}
                          </h2>
                          <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                            {selectedPolicy.description}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEditForm(selectedPolicy)}
                            className="h-8 rounded-[8px] border border-[#23304A] bg-[#141E30] px-2.5 text-xs font-medium text-[#E2E8F0] hover:border-[#334566] hover:bg-[#1A2740]"
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={updatePolicyMutation.isPending}
                            onClick={() =>
                              updatePolicyMutation.mutate({
                                id: selectedPolicy.id,
                                payload: {
                                  status:
                                    selectedPolicy.status === "active" ? "inactive" : "active",
                                },
                              })
                            }
                            className={`h-8 rounded-[8px] border px-2.5 text-xs font-medium ${
                              selectedPolicy.status === "active"
                                ? "border-[#23304A] bg-[#141E30] text-[#CBD5E1] hover:bg-[#1A2740]"
                                : "border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#93C5FD] hover:bg-[#3B82F6]/25"
                            }`}
                          >
                            {selectedPolicy.status === "active" ? "Set Inactive" : "Activate"}
                          </Button>
                        </div>
                      </div>

                      {/* Metadata Strip */}
                      <div className="grid grid-cols-3 divide-x divide-[#1E293B] border-b border-[#23304A] bg-[#0B1120]/60">
                        <div className="px-4 py-2.5">
                          <p className="text-[11px] font-medium text-[#64748B]">Enforced Rules</p>
                          <p className="mt-0.5 text-xs font-semibold text-[#F1F5F9] tabular-nums">
                            {selectedPolicy.rules.length}{" "}
                            {selectedPolicy.rules.length === 1 ? "rule" : "rules"}
                          </p>
                        </div>
                        <div className="px-4 py-2.5">
                          <p className="text-[11px] font-medium text-[#64748B]">Last Updated</p>
                          <p className="mt-0.5 text-xs font-semibold text-[#F1F5F9] tabular-nums">
                            {formatDateShort(selectedPolicy.updated_at)}
                          </p>
                        </div>
                        <div className="px-4 py-2.5">
                          <p className="text-[11px] font-medium text-[#64748B]">Source Page</p>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedKnowledgeFile(selectedPolicy.source_document);
                              setSectionTab("docs");
                              setSearchQuery("");
                              setMobileDetailOpen(true);
                            }}
                            className="mt-0.5 max-w-full truncate font-mono text-xs font-medium text-[#60A5FA] hover:text-[#93C5FD] hover:underline"
                            title={`Open ${selectedPolicy.source_document}`}
                          >
                            {selectedPolicy.source_document}
                          </button>
                        </div>
                      </div>

                      {/* Body Sections */}
                      <div className="divide-y divide-[#1E293B]">
                        <div className="px-5 py-4">
                          <h3 className="text-[11px] font-semibold tracking-[0.04em] text-[#94A3B8] uppercase">
                            Policy Guidance
                          </h3>
                          <p className="mt-2 max-w-[68ch] text-sm leading-6 whitespace-pre-wrap text-[#CBD5E1]">
                            {selectedPolicy.content}
                          </p>
                        </div>

                        <div className="px-5 py-4">
                          <div className="flex items-center justify-between">
                            <h3 className="text-[11px] font-semibold tracking-[0.04em] text-[#94A3B8] uppercase">
                              Enforced Rules
                            </h3>
                            <span className="text-[11px] text-[#94A3B8] tabular-nums">
                              {selectedPolicy.rules.length} active checks
                            </span>
                          </div>

                          {selectedPolicy.rules.length === 0 ? (
                            <p className="mt-2 text-xs text-[#64748B]">
                              No specific bullet rules recorded for this policy.
                            </p>
                          ) : (
                            <ol className="mt-3 space-y-2">
                              {selectedPolicy.rules.map((rule, idx) => (
                                <li
                                  key={`${selectedPolicy.id}-rule-${idx}`}
                                  className="flex items-start gap-3 rounded-[8px] border border-[#1E293B] bg-[#0E1626] px-3.5 py-2.5"
                                >
                                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[#3B82F6]/15 text-[11px] font-semibold text-[#60A5FA] tabular-nums">
                                    {idx + 1}
                                  </span>
                                  <span className="text-xs leading-5 text-[#E2E8F0]">{rule}</span>
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      </div>
                    </Card>
                  </div>
                ) : (
                  <Card
                    size="compact"
                    className="gap-0 rounded-[12px] border border-[#23304A] bg-[#141E30] px-6 py-10 text-center"
                  >
                    <p className="text-sm font-medium text-[#F1F5F9]">Select a policy</p>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Choose a policy from the list to inspect its guidance and enforced rules.
                    </p>
                  </Card>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-5">
          {showAddDoc && (
            <Card
              size="compact"
              className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45)]"
            >
              <div className="flex items-center justify-between border-b border-[#23304A] bg-[#0E1626] px-5 py-3">
                <div className="flex items-center gap-2">
                  <FilePlus2 className="size-4 text-[#60A5FA]" aria-hidden="true" />
                  <h2 className="text-xs font-semibold text-[#F1F5F9]">
                    Add Markdown Knowledge Page
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddDoc(false)}
                  className="rounded-[6px] p-1 text-[#94A3B8] hover:bg-[#1A2740] hover:text-[#F8FAFC]"
                  aria-label="Close markdown form"
                >
                  <X className="size-4" />
                </button>
              </div>
              <form onSubmit={handleAddMarkdown} className="space-y-4 p-5">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                    Filename
                  </label>
                  <input
                    required
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="e.g., api-guidelines.md"
                    className="h-9 w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 font-mono text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none sm:max-w-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">
                    Markdown Content
                  </label>
                  <textarea
                    required
                    rows={6}
                    value={newDocContent}
                    onChange={(e) => setNewDocContent(e.target.value)}
                    placeholder="# API Design Guidelines&#10;&#10;- Version every breaking schema change..."
                    className="w-full rounded-[8px] border border-[#23304A] bg-[#0B1120] px-3 py-2 font-mono text-xs leading-relaxed text-[#F1F5F9] placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 border-t border-[#1E293B] pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowAddDoc(false)}
                    className="h-8 rounded-[8px] border border-[#23304A] bg-[#0E1626] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#1A2740]"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={createDocMutation.isPending}
                    className="h-8 rounded-[8px] bg-[#3B82F6] px-4 text-xs font-medium text-white hover:bg-[#2563EB]"
                  >
                    {createDocMutation.isPending ? "Saving..." : "Save Document"}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {docsQuery.isLoading ? (
            <TableSkeleton rows={5} />
          ) : docsQuery.isError ? (
            <ErrorState
              title="Could not load knowledge documents"
              isRetrying={docsQuery.isFetching}
              onRetry={() => docsQuery.refetch()}
            />
          ) : filteredDocs.length === 0 ? (
            <EmptyState
              Icon={BookOpen}
              title={docs.length === 0 ? "No knowledge documents" : "No matching documents"}
              description={
                docs.length === 0
                  ? "Upload or add a Markdown file in data/ so Recon can reference Northwind guidance."
                  : "Try clearing the search query to see all Northwind files."
              }
            />
          ) : (
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              {/* Left Master Document List */}
              <div
                className={`lg:col-span-4 ${mobileDetailOpen ? "hidden lg:block" : "block"}`}
              >
                <Card
                  size="compact"
                  className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45)]"
                >
                  <div className="flex items-center justify-between border-b border-[#23304A] bg-[#0E1626] px-4 py-2.5">
                    <span className="text-xs font-semibold text-[#F1F5F9]">
                      Documents ({filteredDocs.length})
                    </span>
                    <span className="text-[11px] font-medium text-[#94A3B8]">Northwind data/</span>
                  </div>

                  <div
                    role="listbox"
                    aria-label="Knowledge documents"
                    tabIndex={0}
                    onKeyDown={(e) => handleDocListKeyDown(e, filteredDocs, activeDocFile)}
                    className="divide-y divide-[#1E293B] focus:outline-none"
                  >
                    {filteredDocs.map((doc) => {
                      const isActive = activeDocFile === doc.file;
                      return (
                        <button
                          key={doc.file}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onClick={() => {
                            setSelectedKnowledgeFile(doc.file);
                            setMobileDetailOpen(true);
                          }}
                          className={`relative flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors ${
                            isActive ? "bg-[#3B82F6]/12" : "hover:bg-[#1A2740]"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`absolute inset-y-0 left-0 w-[3px] transition-colors ${
                              isActive ? "bg-[#3B82F6]" : "bg-transparent"
                            }`}
                          />

                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[11px] font-medium text-[#93C5FD]">
                              {doc.category}
                            </span>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                                doc.indexing_status === "indexed"
                                  ? "border-[#10B981]/30 bg-[#10B981]/12 text-[#34D399]"
                                  : "border-[#334566] bg-[#1E293B] text-[#94A3B8]"
                              }`}
                            >
                              <span
                                className={`size-1.5 rounded-full ${
                                  doc.indexing_status === "indexed"
                                    ? "bg-[#10B981]"
                                    : "bg-[#64748B]"
                                }`}
                              />
                              {doc.indexing_status === "indexed" ? "Indexed" : "Empty"}
                            </span>
                          </div>

                          <p className="text-xs leading-snug font-semibold text-[#F1F5F9]">
                            {doc.title}
                          </p>

                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                            <span className="truncate font-mono">{doc.file}</span>
                            <span className="shrink-0 tabular-nums">
                              {formatDateShort(doc.updatedAt)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </Card>
              </div>

              {/* Right Markdown Reader */}
              <div
                className={`lg:col-span-8 ${mobileDetailOpen ? "block" : "hidden lg:block"}`}
              >
                <div className="flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={() => setMobileDetailOpen(false)}
                    className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] lg:hidden"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden="true" />
                    <span>Back to documents</span>
                  </button>

                  {pageQuery.isLoading ? (
                    <TableSkeleton rows={6} />
                  ) : pageQuery.data ? (
                    <Card
                      size="compact"
                      className="gap-0 overflow-hidden rounded-[12px] border border-[#23304A] bg-[#141E30] py-0 shadow-[0_1px_2px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.03)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#23304A] bg-[#0E1626] px-5 py-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText
                            className="size-4 shrink-0 text-[#60A5FA]"
                            aria-hidden="true"
                          />
                          <span className="truncate font-mono text-xs font-medium text-[#F1F5F9]">
                            {pageQuery.data.file}
                          </span>
                          {activeDocMeta?.category && (
                            <span className="rounded-full border border-[#23304A] bg-[#141E30] px-2 py-0.5 text-[11px] font-medium text-[#CBD5E1]">
                              {activeDocMeta.category}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[#94A3B8] tabular-nums">
                          Updated {formatDateShort(pageQuery.data.updatedAt)}
                        </span>
                      </div>

                      <div className="px-6 py-5">
                        <div className="markdown-body max-w-[72ch]">
                          <Markdown remarkPlugins={[remarkGfm]}>
                            {pageQuery.data.content}
                          </Markdown>
                        </div>
                      </div>
                    </Card>
                  ) : (
                    <Card
                      size="compact"
                      className="gap-0 rounded-[12px] border border-[#23304A] bg-[#141E30] px-6 py-10 text-center"
                    >
                      <p className="text-sm font-medium text-[#F1F5F9]">Select a document</p>
                      <p className="mt-1 text-xs text-[#94A3B8]">
                        Choose a file from the list to inspect its Markdown contents.
                      </p>
                    </Card>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
