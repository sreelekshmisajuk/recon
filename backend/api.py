"""FastAPI HTTP server for the Northwind Recon Enterprise AI Governance Platform."""

from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
import re
import sys
from typing import Any, Literal
import uuid

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from dotenv import load_dotenv
from fastapi import FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.harness import run_recon_followup, run_recon_harness
from backend.knowledge import DATA_DIR
from backend.llm_client import call_gemini, get_gemini_api_key, get_masked_api_key
from backend.mcp_server import mcp as recon_mcp
from backend.models import (
    AuthResponse,
    PolicyCreate,
    PolicyRecord,
    PolicyUpdate,
    ReconAuditEvent,
    ReconRequest,
    UserLogin,
    UserPublic,
    UserRegister,
    WorkspaceSettings,
    WorkspaceSettingsUpdate,
)
from backend.storage import (
    ensure_settings,
    get_audit_event,
    get_policy,
    get_user_by_token,
    init_db,
    list_audit_events,
    list_policies,
    login_user,
    logout_token,
    register_user,
    save_policy,
    update_settings,
)

load_dotenv(PROJECT_ROOT / ".env")

APP_VERSION = "0.2.0"


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Northwind Recon Enterprise API",
    version=APP_VERSION,
    description="Enterprise AI governance, policy evaluation, knowledge base, and MCP integration API.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _ui_status(decision: str, require_human_approval: bool) -> Literal["allowed", "warning", "blocked", "needs_approval"]:
    if decision == "block":
        return "blocked"
    if decision == "warn":
        return "needs_approval" if require_human_approval else "warning"
    if decision == "coach":
        return "warning"
    return "allowed"


def _extract_doc_title(filename: str, content: str) -> str:
    for line in content.splitlines():
        stripped = line.strip()
        if stripped.startswith("# "):
            return stripped[2:].strip()
    return Path(filename).stem.replace("-", " ").replace("_", " ").title()


def _infer_doc_category(filename: str) -> str:
    lower = filename.lower()
    if "policy" in lower:
        return "Policy"
    if "decision" in lower or "adr" in lower:
        return "Company Decision"
    if "goal" in lower:
        return "Company Goals"
    if "schedule" in lower or lower.endswith(".json"):
        return "Operations Config"
    return "Engineering Guideline"


def _list_knowledge_files() -> list[dict[str, Any]]:
    if not DATA_DIR.exists():
        return []
    items: list[dict[str, Any]] = []
    for path in sorted(DATA_DIR.iterdir()):
        if path.is_file() and path.suffix in {".md", ".json", ".txt"}:
            content = path.read_text(encoding="utf-8")
            mtime = datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc).isoformat()
            items.append(
                {
                    "file": path.name,
                    "title": _extract_doc_title(path.name, content),
                    "category": _infer_doc_category(path.name),
                    "file_type": path.suffix.lstrip(".").upper(),
                    "indexing_status": "indexed" if content.strip() else "empty",
                    "updatedAt": mtime,
                    "content": content,
                }
            )
    return items


class HealthResponse(BaseModel):
    ok: bool
    provider: str
    model: str
    api_configured: bool
    masked_api_key: str
    version: str


class DashboardSummaryResponse(BaseModel):
    policy_checks: int
    warnings: int
    blocked_actions: int
    needs_approval: int
    allowed: int
    knowledge_sources: int
    active_policies: int
    indexed_knowledge_sources: int
    last_sync_at: str | None
    retrieval_status: str


class ActivityItem(BaseModel):
    id: str
    time: str
    request: str
    source: str
    identity: str | None = None
    status: Literal["allowed", "warning", "blocked", "needs_approval"]
    raw_decision: str
    risk_level: str
    policy_id: str | None = None
    policy_title: str | None = None
    detected_action: str
    retrieved_docs: list[str]
    rules_evaluated: list[str]
    conflicts_detected: list[str]
    deterministic_reason: str
    llm_explanation: str
    recommended_action: str
    coaching_questions: list[str]
    layer_triggered: str
    parent_event_id: str | None = None
    is_seed: bool = False


class DecisionRecord(BaseModel):
    id: str
    time: str
    request_summary: str
    applicable_policy: str
    status: Literal["allowed", "warning", "blocked", "needs_approval"]
    deterministic_evaluation: str
    llm_explanation: str
    recommended_human_action: str
    matched_docs: list[str]
    conflicts_detected: list[str]
    layer: str
    is_seed: bool = False


class KnowledgeItem(BaseModel):
    file: str
    title: str
    category: str
    file_type: str
    indexing_status: Literal["indexed", "empty"]
    updatedAt: str


class KnowledgePageResponse(BaseModel):
    file: str
    title: str
    category: str
    file_type: str
    indexing_status: Literal["indexed", "empty"]
    updatedAt: str
    content: str


class KnowledgeCreate(BaseModel):
    file: str = Field(..., min_length=3)
    content: str = Field(..., min_length=1)


class FollowUpRequest(BaseModel):
    parent_event_id: str
    prompt: str = Field(..., min_length=1)


class EvaluationResultResponse(BaseModel):
    id: str
    time: str
    status: Literal["allowed", "warning", "blocked", "needs_approval"]
    detected_action: str
    relevant_policy: str
    policy_evidence: list[str]
    matched_docs: list[str]
    risk_level: str
    explanation: str
    deterministic_reason: str
    recommended_action: str
    coaching_questions: list[str]
    parent_event_id: str | None = None


class McpToolInfo(BaseModel):
    name: str
    description: str
    input_schema: dict[str, Any]


class McpStatusResponse(BaseModel):
    server_name: str
    transport: str
    connection_status: Literal["not_connected", "configured_stdio"]
    status_label: str
    command: str
    args: list[str]
    tools_count: int
    note: str


class SettingsResponse(BaseModel):
    workspace_name: str
    environment: str
    enforcement_mode: str
    warn_behaviour: str
    block_behaviour: str
    require_human_approval: bool
    llm_provider: str
    llm_model: str
    api_configured: bool
    masked_api_key: str
    updated_at: str


class TestConnectionResponse(BaseModel):
    ok: bool
    provider: str
    model: str
    message: str


class HarnessLayerItem(BaseModel):
    layer: str
    status: Literal["live", "planned"]
    summary: str


def _to_activity_item(ev: ReconAuditEvent, require_approval: bool) -> ActivityItem:
    return ActivityItem(
        id=ev.id,
        time=ev.created_at,
        request=ev.prompt,
        source=ev.source,
        identity=ev.developer if ev.developer else None,
        status=_ui_status(ev.decision, require_approval),
        raw_decision=ev.decision,
        risk_level=ev.risk_level,
        policy_id=ev.policy_id,
        policy_title=ev.policy_title,
        detected_action=ev.detected_action,
        retrieved_docs=ev.matched_docs,
        rules_evaluated=ev.rule_violations if ev.rule_violations else (
            [f"Checked against {', '.join(ev.matched_docs)}"] if ev.matched_docs else ["General alignment check"]
        ),
        conflicts_detected=ev.rule_violations,
        deterministic_reason=ev.why,
        llm_explanation=ev.response,
        recommended_action=ev.recommended_action or "Proceed following standard Northwind guidelines.",
        coaching_questions=ev.coaching_questions,
        layer_triggered=ev.layer_triggered,
        parent_event_id=ev.parent_event_id,
        is_seed=ev.is_seed,
    )


def _to_eval_result(ev: ReconAuditEvent, require_approval: bool) -> EvaluationResultResponse:
    return EvaluationResultResponse(
        id=ev.id,
        time=ev.created_at,
        status=_ui_status(ev.decision, require_approval),
        detected_action=ev.detected_action,
        relevant_policy=ev.policy_title or "General Engineering Alignment",
        policy_evidence=ev.rule_violations,
        matched_docs=ev.matched_docs,
        risk_level=ev.risk_level,
        explanation=ev.response,
        deterministic_reason=ev.why,
        recommended_action=ev.recommended_action,
        coaching_questions=ev.coaching_questions,
        parent_event_id=ev.parent_event_id,
    )


@app.get("/api/health", response_model=HealthResponse)
def health() -> HealthResponse:
    settings = ensure_settings()
    return HealthResponse(
        ok=True,
        provider=settings.llm_provider,
        model=settings.llm_model,
        api_configured=get_gemini_api_key() is not None,
        masked_api_key=get_masked_api_key(),
        version=APP_VERSION,
    )


@app.get("/api/dashboard/summary", response_model=DashboardSummaryResponse)
def get_dashboard_summary() -> DashboardSummaryResponse:
    events = list_audit_events(limit=500)
    policies = list_policies()
    settings = ensure_settings()
    knowledge_files = _list_knowledge_files()

    warnings = 0
    blocked_actions = 0
    needs_approval = 0
    allowed = 0
    for ev in events:
        st = _ui_status(ev.decision, settings.require_human_approval)
        if st == "blocked":
            blocked_actions += 1
        elif st == "needs_approval":
            needs_approval += 1
            warnings += 1
        elif st == "warning":
            warnings += 1
        else:
            allowed += 1

    indexed_count = sum(1 for k in knowledge_files if k["indexing_status"] == "indexed")
    last_sync = max((k["updatedAt"] for k in knowledge_files), default=None)

    return DashboardSummaryResponse(
        policy_checks=len(events),
        warnings=warnings,
        blocked_actions=blocked_actions,
        needs_approval=needs_approval,
        allowed=allowed,
        knowledge_sources=len(knowledge_files),
        active_policies=sum(1 for p in policies if p.status == "active"),
        indexed_knowledge_sources=indexed_count,
        last_sync_at=last_sync,
        retrieval_status="Ready" if indexed_count > 0 else "No sources indexed",
    )


@app.get("/api/activity", response_model=list[ActivityItem])
def get_activity(
    search: str = Query(default=""),
    status: str = Query(default="all"),
    policy: str = Query(default="all"),
    date: str = Query(default=""),
    sort: Literal["newest", "oldest"] = Query(default="newest"),
    limit: int = Query(default=100, ge=1, le=500),
) -> list[ActivityItem]:
    settings = ensure_settings()
    events = list_audit_events(limit=limit)
    if sort == "oldest":
        events = list(reversed(events))

    q = search.strip().lower()
    items: list[ActivityItem] = []
    for ev in events:
        item = _to_activity_item(ev, settings.require_human_approval)
        if status != "all" and item.status != status:
            continue
        if policy != "all" and item.policy_id != policy and item.policy_title != policy:
            continue
        if date and not item.time.startswith(date):
            continue
        if q and q not in item.request.lower() and q not in (item.policy_title or "").lower():
            continue
        items.append(item)
    return items


@app.get("/api/activity/{event_id}", response_model=ActivityItem)
def get_activity_detail(event_id: str) -> ActivityItem:
    ev = get_audit_event(event_id)
    if not ev:
        raise HTTPException(status_code=404, detail="Activity record not found")
    settings = ensure_settings()
    return _to_activity_item(ev, settings.require_human_approval)


@app.get("/api/decisions", response_model=list[DecisionRecord])
def get_decisions(limit: int = Query(default=100, ge=1, le=500)) -> list[DecisionRecord]:
    settings = ensure_settings()
    events = list_audit_events(limit=limit)
    results: list[DecisionRecord] = []
    for ev in events:
        results.append(
            DecisionRecord(
                id=ev.id,
                time=ev.created_at,
                request_summary=ev.prompt,
                applicable_policy=ev.policy_title or "General Engineering Alignment",
                status=_ui_status(ev.decision, settings.require_human_approval),
                deterministic_evaluation=ev.why,
                llm_explanation=ev.response,
                recommended_human_action=ev.recommended_action or "Proceed following standard engineering practices.",
                matched_docs=ev.matched_docs,
                conflicts_detected=ev.rule_violations,
                layer=ev.layer_triggered,
                is_seed=ev.is_seed,
            )
        )
    return results


@app.get("/api/policies", response_model=list[PolicyRecord])
def api_list_policies() -> list[PolicyRecord]:
    return list_policies()


@app.get("/api/policies/{policy_id}", response_model=PolicyRecord)
def api_get_policy(policy_id: str) -> PolicyRecord:
    pol = get_policy(policy_id)
    if not pol:
        raise HTTPException(status_code=404, detail="Policy not found")
    return pol


@app.post("/api/policies", response_model=PolicyRecord)
def api_create_policy(payload: PolicyCreate) -> PolicyRecord:
    slug = re.sub(r"[^a-z0-9]+", "_", payload.title.lower()).strip("_")
    pol = PolicyRecord(
        id=f"pol_{slug}_{uuid.uuid4().hex[:6]}",
        title=payload.title.strip(),
        category=payload.category.strip(),
        description=payload.description.strip(),
        content=payload.content.strip(),
        rules=[r.strip() for r in payload.rules if r.strip()],
        source_document=payload.source_document.strip() or "custom-policy.md",
        version=payload.version.strip() or "1.0",
        status=payload.status,
        updated_at=datetime.now(timezone.utc).isoformat(),
    )
    return save_policy(pol)


@app.patch("/api/policies/{policy_id}", response_model=PolicyRecord)
def api_update_policy(policy_id: str, payload: PolicyUpdate) -> PolicyRecord:
    existing = get_policy(policy_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Policy not found")
    updated = existing.model_copy(
        update={
            **payload.model_dump(exclude_none=True),
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    return save_policy(updated)


def _extract_bearer_token(authorization: str | None) -> str:
    if not authorization:
        return ""
    if authorization.lower().startswith("bearer "):
        return authorization[7:].strip()
    return ""


@app.post("/api/auth/register", response_model=AuthResponse)
def api_register(payload: UserRegister) -> AuthResponse:
    if "@" not in payload.email:
        raise HTTPException(status_code=400, detail="Please provide a valid email address.")
    try:
        return register_user(payload.name, payload.email, payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post("/api/auth/login", response_model=AuthResponse)
def api_login(payload: UserLogin) -> AuthResponse:
    res = login_user(payload.email, payload.password)
    if not res:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    return res


@app.get("/api/auth/me", response_model=UserPublic)
def api_me(authorization: str | None = Header(default=None)) -> UserPublic:
    token = _extract_bearer_token(authorization)
    user = get_user_by_token(token)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    return user


@app.post("/api/auth/logout")
def api_logout(authorization: str | None = Header(default=None)) -> dict[str, bool]:
    token = _extract_bearer_token(authorization)
    logout_token(token)
    return {"ok": True}


@app.post("/api/evaluate", response_model=EvaluationResultResponse)
def api_evaluate(
    payload: ReconRequest,
    authorization: str | None = Header(default=None),
) -> EvaluationResultResponse:
    token = _extract_bearer_token(authorization)
    user = get_user_by_token(token) if token else None
    req = payload.model_copy(
        update={
            "source": payload.source or "playground",
            "developer": user.name if user else payload.developer,
        }
    )
    ev = run_recon_harness(req)
    settings = ensure_settings()
    return _to_eval_result(ev, settings.require_human_approval)


@app.post("/api/evaluate/follow-up", response_model=EvaluationResultResponse)
def api_evaluate_followup(payload: FollowUpRequest) -> EvaluationResultResponse:
    ev = run_recon_followup(payload.parent_event_id, payload.prompt)
    settings = ensure_settings()
    return _to_eval_result(ev, settings.require_human_approval)


@app.get("/api/knowledge", response_model=list[KnowledgeItem])
def api_list_knowledge(search: str = Query(default="")) -> list[KnowledgeItem]:
    q = search.strip().lower()
    items = _list_knowledge_files()
    out: list[KnowledgeItem] = []
    for item in items:
        if q and q not in item["title"].lower() and q not in item["file"].lower():
            continue
        out.append(
            KnowledgeItem(
                file=item["file"],
                title=item["title"],
                category=item["category"],
                file_type=item["file_type"],
                indexing_status=item["indexing_status"],
                updatedAt=item["updatedAt"],
            )
        )
    return out


@app.get("/api/knowledge/{file_name}", response_model=KnowledgePageResponse)
def api_get_knowledge_page(file_name: str) -> KnowledgePageResponse:
    if "/" in file_name or "\\" in file_name or ".." in file_name:
        raise HTTPException(status_code=400, detail="Invalid filename")
    target = (DATA_DIR / file_name).resolve()
    if not target.is_file() or target.parent != DATA_DIR.resolve():
        raise HTTPException(status_code=404, detail="Knowledge document not found")

    raw = target.read_text(encoding="utf-8")
    content = f"# {_extract_doc_title(target.name, raw)}\n\n```json\n{raw.strip()}\n```" if target.suffix == ".json" else raw
    mtime = datetime.fromtimestamp(target.stat().st_mtime, tz=timezone.utc).isoformat()
    return KnowledgePageResponse(
        file=target.name,
        title=_extract_doc_title(target.name, raw),
        category=_infer_doc_category(target.name),
        file_type=target.suffix.lstrip(".").upper(),
        indexing_status="indexed" if raw.strip() else "empty",
        updatedAt=mtime,
        content=content,
    )


@app.post("/api/knowledge", response_model=KnowledgeItem)
def api_create_knowledge_doc(payload: KnowledgeCreate) -> KnowledgeItem:
    safe_name = Path(payload.file.strip()).name
    if not safe_name.endswith((".md", ".txt")):
        safe_name = f"{safe_name}.md"
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    target = (DATA_DIR / safe_name).resolve()
    if target.parent != DATA_DIR.resolve():
        raise HTTPException(status_code=400, detail="Invalid filename")
    target.write_text(payload.content, encoding="utf-8")
    mtime = datetime.fromtimestamp(target.stat().st_mtime, tz=timezone.utc).isoformat()
    return KnowledgeItem(
        file=target.name,
        title=_extract_doc_title(target.name, payload.content),
        category=_infer_doc_category(target.name),
        file_type=target.suffix.lstrip(".").upper(),
        indexing_status="indexed",
        updatedAt=mtime,
    )


@app.post("/api/knowledge/upload", response_model=KnowledgeItem)
async def api_upload_knowledge_doc(file: UploadFile = File(...)) -> KnowledgeItem:
    safe_name = Path(file.filename or "uploaded-doc.md").name
    if Path(safe_name).suffix.lower() not in {".md", ".txt", ".json"}:
        raise HTTPException(status_code=400, detail="Only .md, .txt, and .json documents are supported")
    raw_bytes = await file.read()
    content = raw_bytes.decode("utf-8", errors="replace")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    target = (DATA_DIR / safe_name).resolve()
    if target.parent != DATA_DIR.resolve():
        raise HTTPException(status_code=400, detail="Invalid filename")
    target.write_text(content, encoding="utf-8")
    mtime = datetime.fromtimestamp(target.stat().st_mtime, tz=timezone.utc).isoformat()
    return KnowledgeItem(
        file=target.name,
        title=_extract_doc_title(target.name, content),
        category=_infer_doc_category(target.name),
        file_type=target.suffix.lstrip(".").upper(),
        indexing_status="indexed" if content.strip() else "empty",
        updatedAt=mtime,
    )


@app.get("/api/mcp/status", response_model=McpStatusResponse)
async def api_mcp_status() -> McpStatusResponse:
    tools = await recon_mcp.list_tools()
    venv_python = str(PROJECT_ROOT / "backend" / ".venv" / "Scripts" / "python.exe")
    server_script = str(PROJECT_ROOT / "backend" / "mcp_server.py")
    return McpStatusResponse(
        server_name="Recon",
        transport="stdio",
        connection_status="configured_stdio",
        status_label="Configured (local stdio — verify in client)",
        command=venv_python,
        args=[server_script],
        tools_count=len(tools),
        note="MCP runs over local stdio when launched by Claude Desktop, Claude Code, or Cursor. Active client sessions cannot be passively detected over HTTP.",
    )


@app.get("/api/mcp/tools", response_model=list[McpToolInfo])
async def api_mcp_tools() -> list[McpToolInfo]:
    tools = await recon_mcp.list_tools()
    return [
        McpToolInfo(
            name=t.name,
            description=t.description or "",
            input_schema=t.input_schema if isinstance(t.input_schema, dict) else {},
        )
        for t in tools
    ]


@app.get("/api/settings", response_model=SettingsResponse)
def api_get_settings() -> SettingsResponse:
    settings = ensure_settings()
    return SettingsResponse(
        **settings.model_dump(),
        api_configured=get_gemini_api_key() is not None,
        masked_api_key=get_masked_api_key(),
    )


@app.patch("/api/settings", response_model=SettingsResponse)
def api_update_settings(payload: WorkspaceSettingsUpdate) -> SettingsResponse:
    updated = update_settings(payload)
    return SettingsResponse(
        **updated.model_dump(),
        api_configured=get_gemini_api_key() is not None,
        masked_api_key=get_masked_api_key(),
    )


@app.post("/api/settings/test-connection", response_model=TestConnectionResponse)
def api_test_llm_connection() -> TestConnectionResponse:
    settings = ensure_settings()
    if get_gemini_api_key() is None:
        return TestConnectionResponse(
            ok=False,
            provider=settings.llm_provider,
            model=settings.llm_model,
            message="GEMINI_API_KEY is not configured in .env.",
        )
    text, model_used, err = call_gemini(
        system_instruction="Respond with the word OK only.",
        user_content="Health check",
        temperature=0.0,
        preferred_model=settings.llm_model,
    )
    if err or not text:
        return TestConnectionResponse(
            ok=False,
            provider=settings.llm_provider,
            model=model_used,
            message=f"Connection check failed: {err}",
        )
    return TestConnectionResponse(
        ok=True,
        provider=settings.llm_provider,
        model=model_used,
        message=f"Connected successfully using {model_used}.",
    )


@app.get("/api/harness", response_model=list[HarnessLayerItem])
def api_harness() -> list[HarnessLayerItem]:
    return [
        HarnessLayerItem(
            layer="Safety",
            status="planned",
            summary="Pre-flight secret redaction, prompt-injection isolation, and destructive action gating (lightweight regex pre-check active).",
        ),
        HarnessLayerItem(
            layer="Guardrails",
            status="live",
            summary="Checks requests against Northwind policies, ADRs, and Q4 goals using deterministic rules plus Gemini structured evaluation.",
        ),
        HarnessLayerItem(
            layer="Behaviour",
            status="planned",
            summary="Adaptive Socratic coaching and reasoning verification loops before unlocking risky releases (coaching directive active).",
        ),
        HarnessLayerItem(
            layer="LLM",
            status="live",
            summary="Synthesizes Northwind-aligned guidance via Google Gemini constrained by the Guardrails decision lock.",
        ),
    ]
