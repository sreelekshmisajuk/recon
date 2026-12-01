"""Shared Pydantic models for Recon harness, policies, settings, MCP, and API."""

from typing import Any, Literal
from pydantic import BaseModel, Field


DecisionType = Literal["allow", "coach", "warn", "block"]
LayerType = Literal["safety", "guardrails", "behaviour", "none"]
RiskLevelType = Literal["low", "medium", "high", "critical"]
PolicyStatusType = Literal["active", "inactive"]
EnforcementModeType = Literal["strict", "balanced", "advisory"]


class LayerStepTrace(BaseModel):
    """Execution status of a single stage in the Recon Agent Harness."""

    layer: Literal["Safety", "Guardrails", "Behaviour", "LLM"]
    status: Literal["passed", "triggered", "blocked", "completed", "skipped"]
    note: str


class ReconRequest(BaseModel):
    """Input payload evaluated by the Recon Agent Harness."""

    prompt: str = Field(..., min_length=1, description="Request or question to evaluate")
    source: str = Field(default="api", description="Originating client/source (e.g., mcp:recon_check_action, playground)")
    service: str | None = Field(default=None, description="Target service if known (e.g., billing)")
    day_of_week: str | None = Field(default=None, description="Day context override for evaluation")
    hour_24: int | None = Field(default=None, ge=0, le=23, description="Hour context override (0-23)")
    has_on_call_signoff: bool = Field(default=False, description="Whether explicit on-call approval exists")
    active_p1_outage: bool = Field(default=False, description="Whether an active P1 customer outage has been declared")
    developer: str | None = Field(default=None, description="Optional caller identity if provided by client")
    parent_event_id: str | None = Field(default=None, description="Parent evaluation ID for follow-up questions")


class ReconAuditEvent(BaseModel):
    """Persisted record of one Recon evaluation and decision."""

    id: str
    created_at: str
    developer: str | None = None
    source: str
    prompt: str
    context_summary: dict[str, Any]
    layer_triggered: LayerType
    decision: DecisionType
    detected_action: str = "General engineering inquiry"
    risk_level: RiskLevelType = "low"
    policy_id: str | None = None
    policy_title: str | None = None
    matched_docs: list[str]
    rule_violations: list[str]
    why: str
    coaching_questions: list[str]
    recommended_action: str = "Proceed following standard engineering practices."
    response: str
    layer_trace: list[LayerStepTrace]
    parent_event_id: str | None = None
    is_seed: bool = False


class PolicyRecord(BaseModel):
    """Governance policy stored in SQLite."""

    id: str
    title: str
    category: str
    description: str
    content: str
    rules: list[str]
    source_document: str
    version: str
    status: PolicyStatusType = "active"
    updated_at: str


class PolicyCreate(BaseModel):
    """Payload to create a new policy."""

    title: str = Field(..., min_length=2)
    category: str = Field(..., min_length=2)
    description: str = Field(..., min_length=2)
    content: str = Field(..., min_length=2)
    rules: list[str] = Field(default_factory=list)
    source_document: str = "custom-policy.md"
    version: str = "1.0"
    status: PolicyStatusType = "active"


class PolicyUpdate(BaseModel):
    """Payload to update an existing policy."""

    title: str | None = None
    category: str | None = None
    description: str | None = None
    content: str | None = None
    rules: list[str] | None = None
    source_document: str | None = None
    version: str | None = None
    status: PolicyStatusType | None = None


class WorkspaceSettings(BaseModel):
    """Persisted workspace, LLM, and evaluation settings."""

    workspace_name: str = "Northwind"
    environment: str = "Development"
    enforcement_mode: EnforcementModeType = "balanced"
    warn_behaviour: Literal["coach_and_require_ack", "warn_only"] = "coach_and_require_ack"
    block_behaviour: Literal["hard_stop", "escalate_to_oncall"] = "hard_stop"
    require_human_approval: bool = True
    llm_provider: str = "Google Gemini"
    llm_model: str = "gemini-3-flash-preview"
    updated_at: str


class WorkspaceSettingsUpdate(BaseModel):
    """Partial update payload for workspace settings."""

    workspace_name: str | None = None
    environment: str | None = None
    enforcement_mode: EnforcementModeType | None = None
    warn_behaviour: Literal["coach_and_require_ack", "warn_only"] | None = None
    block_behaviour: Literal["hard_stop", "escalate_to_oncall"] | None = None
    require_human_approval: bool | None = None
    llm_model: str | None = None


class UserRegister(BaseModel):
    """Payload to register a real user account."""

    name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)


class UserLogin(BaseModel):
    """Payload to sign in with an existing account."""

    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)


class UserPublic(BaseModel):
    """Public user profile returned by auth endpoints (never includes password hash)."""

    id: str
    name: str
    email: str
    created_at: str


class AuthResponse(BaseModel):
    """Session token and authenticated user profile."""

    token: str
    user: UserPublic
