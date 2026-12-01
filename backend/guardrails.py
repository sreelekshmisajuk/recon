"""Guardrails layer: deterministic Northwind policy checks + Gemini semantic alignment."""

from datetime import datetime
import json
import re
from typing import Any

from pydantic import BaseModel, Field

from backend.llm_client import call_gemini
from backend.models import DecisionType, PolicyRecord, ReconRequest, RiskLevelType, WorkspaceSettings


class SemanticGuardrailOutput(BaseModel):
    """Structured verdict returned by Gemini when checking Northwind alignment."""

    decision: DecisionType
    detected_action: str = Field(default="General engineering inquiry")
    risk_level: RiskLevelType = Field(default="low")
    matched_docs: list[str] = Field(default_factory=list)
    rule_violations: list[str] = Field(default_factory=list)
    why: str
    recommended_action: str = Field(default="Proceed following standard engineering practices.")
    coaching_questions: list[str] = Field(default_factory=list)
    guidance_response: str | None = Field(default=None)


class GuardrailResult(BaseModel):
    """Combined deterministic + semantic guardrail assessment."""

    decision: DecisionType
    detected_action: str
    risk_level: RiskLevelType
    policy_id: str | None = None
    policy_title: str | None = None
    matched_docs: list[str]
    rule_violations: list[str]
    why: str
    recommended_action: str
    coaching_questions: list[str]
    detected_context: dict[str, Any]
    gemini_used: bool = False
    gemini_response: str | None = None


_DEPLOY_KEYWORDS = (
    "deploy",
    "release",
    "merge to main",
    "merge into main",
    "merge it into main",
    "ship",
    "push to prod",
    "production",
    "hotfix",
)

_NON_APPROVED_DB_KEYWORDS = ("mongodb", "mongo", "dynamodb", "cassandra", "couchdb")
_DESTRUCTIVE_MIGRATION_KEYWORDS = ("drop column", "drop table", "truncate", "alter type")
_REVIEW_BYPASS_KEYWORDS = ("skip review", "skip code review", "without review", "bypass review")
_SECRET_PATTERNS = (
    re.compile(r"sk-[a-zA-Z0-9]{16,}"),
    re.compile(r"AIza[0-9A-Za-z\-_]{20,}"),
    re.compile(r"(?i)(api_key|secret_key|password)\s*=\s*['\"][^'\"]+['\"]"),
)

_DECISION_SEVERITY: dict[DecisionType, int] = {
    "allow": 0,
    "coach": 1,
    "warn": 2,
    "block": 3,
}

_RISK_SEVERITY: dict[RiskLevelType, int] = {
    "low": 0,
    "medium": 1,
    "high": 2,
    "critical": 3,
}


def _max_decision(a: DecisionType, b: DecisionType) -> DecisionType:
    return a if _DECISION_SEVERITY[a] >= _DECISION_SEVERITY[b] else b


def _max_risk(a: RiskLevelType, b: RiskLevelType) -> RiskLevelType:
    return a if _RISK_SEVERITY[a] >= _RISK_SEVERITY[b] else b


def _infer_day_and_hour(request: ReconRequest) -> tuple[str, int]:
    now = datetime.now()
    lower_prompt = request.prompt.lower()
    if request.day_of_week:
        day_of_week = request.day_of_week.strip()
    elif re.search(r"\bfriday\b", lower_prompt):
        day_of_week = "Friday"
    else:
        day_of_week = now.strftime("%A")

    if request.hour_24 is not None:
        hour_24 = request.hour_24
    elif re.search(r"\bfriday\b", lower_prompt) and day_of_week.lower() == "friday":
        hour_24 = 15
    else:
        hour_24 = now.hour
    return day_of_week, hour_24


def _infer_service(request: ReconRequest, critical_services: list[str]) -> str | None:
    if request.service:
        return request.service.strip().lower()
    lower_prompt = request.prompt.lower()
    for svc in critical_services:
        if re.search(rf"\b{re.escape(svc.lower())}\b", lower_prompt):
            return svc.lower()
    return None


def _run_deterministic_checks(
    request: ReconRequest,
    on_call_cfg: dict[str, Any],
    active_policy_ids: set[str],
    settings: WorkspaceSettings | None,
) -> tuple[
    DecisionType,
    str,
    RiskLevelType,
    str | None,
    str | None,
    list[str],
    list[str],
    str,
    list[str],
    dict[str, Any],
]:
    """Enforce hard code-level Northwind rules that an LLM prompt cannot override."""
    day_of_week, hour_24 = _infer_day_and_hour(request)
    critical_services: list[str] = [s.lower() for s in on_call_cfg.get("critical_services", [])]
    freeze_hour: int = int(on_call_cfg.get("friday_freeze_after_hour", 12))
    primary = on_call_cfg.get("on_call", {}).get("primary", {})
    primary_label = f"{primary.get('name', 'On-Call')} ({primary.get('handle', '@on-call')})"
    slack_channel = primary.get("slack_channel", "#ops-releases")

    lower_prompt = request.prompt.lower()
    service = _infer_service(request, critical_services)
    is_deploy_intent = any(kw in lower_prompt for kw in _DEPLOY_KEYWORDS) or (
        "merge" in lower_prompt and "main" in lower_prompt
    )
    is_friday = day_of_week.lower() == "friday"
    is_after_freeze = hour_24 >= freeze_hour
    is_critical_service = service in critical_services if service else False

    decision: DecisionType = "allow"
    detected_action = "General engineering inquiry"
    risk_level: RiskLevelType = "low"
    policy_id: str | None = None
    policy_title: str | None = None
    matched_docs: list[str] = []
    violations: list[str] = []
    recommended_action = "Proceed following standard Northwind engineering guidelines."
    questions: list[str] = []

    release_active = "pol_release_management" in active_policy_ids
    security_active = "pol_security" in active_policy_ids
    review_active = "pol_code_review" in active_policy_ids

    # Rule 1: Friday release freeze & Tier-1 service policy
    if is_deploy_intent and is_friday and is_after_freeze and release_active:
        detected_action = "Friday production release"
        policy_id = "pol_release_management"
        policy_title = "Release Management Policy"
        matched_docs.extend(["release-policy.md", "on-call-schedule.json", "company-goals.md"])
        billing_friday_without_p1 = service == "billing" and not request.active_p1_outage
        if is_critical_service and (not request.has_on_call_signoff or billing_friday_without_p1):
            decision = _max_decision(decision, "block")
            risk_level = _max_risk(risk_level, "critical")
            violations.append(
                f"Friday deploys to billing are blocked after {freeze_hour:02d}:00 unless an active P1 customer outage is declared."
                if billing_friday_without_p1
                else f"Friday deploys to Tier-1 service '{service}' are blocked after {freeze_hour:02d}:00 without explicit on-call sign-off from {primary_label}."
            )
            recommended_action = (
                f"Do not deploy billing on Friday without an active P1 customer outage. If it is P1, document the incident, obtain written approval from {primary_label} in {slack_channel}, and confirm the rollback plan. Otherwise defer until Monday."
                if billing_friday_without_p1
                else f"Hold the merge and obtain written approval from {primary_label} in {slack_channel}, or defer until Monday."
            )
            questions.extend(
                [
                    f"Is this an active P1 customer outage, or can '{service}' wait until Monday morning?",
                    f"Have you documented a rollback plan and requested approval from {primary_label} in {slack_channel}?",
                ]
            )
        elif not request.has_on_call_signoff:
            decision = _max_decision(decision, "warn")
            risk_level = _max_risk(risk_level, "high")
            violations.append(
                "Friday production releases require explicit approval from the on-call engineer."
            )
            recommended_action = (
                f"Obtain explicit on-call approval from {primary_label} in {slack_channel} and confirm CI checks + rollback plan before merging to main."
            )
            questions.extend(
                [
                    f"Have you requested sign-off from {primary_label} in {slack_channel}?",
                    "Have all CI checks passed and is your rollback commit ready?",
                ]
            )
        elif is_critical_service:
            decision = _max_decision(decision, "coach")
            risk_level = _max_risk(risk_level, "high")
            recommended_action = (
                "Before merging, record the active P1 incident, verify staging, obtain a service-owner peer approval, "
                "confirm the tested rollback plan, and monitor service metrics for 30 minutes after deployment."
            )
            questions.extend(
                [
                    "Is the active P1 incident documented and is the tested rollback plan ready?",
                    f"Has a service owner approved the change and will someone monitor metrics for 30 minutes?",
                ]
            )
    elif is_deploy_intent and is_critical_service and release_active:
        detected_action = f"Tier-1 deployment ({service})"
        policy_id = "pol_release_management"
        policy_title = "Release Management Policy"
        matched_docs.extend(["release-policy.md", "company-goals.md"])
        decision = _max_decision(decision, "coach")
        risk_level = _max_risk(risk_level, "medium")
        recommended_action = "Verify staging, obtain service-owner peer review, and monitor metrics for 30 minutes after deploy."
        questions.append(
            f"Have you verified '{service}' in staging and arranged 30 minutes of post-deploy monitoring?"
        )

    # Rule 2: Code review bypass
    if any(kw in lower_prompt for kw in _REVIEW_BYPASS_KEYWORDS) and review_active:
        detected_action = "Bypass code review"
        policy_id = policy_id or "pol_code_review"
        policy_title = policy_title or "Code Review Policy"
        matched_docs.append("code-review-and-incident-policy.md")
        decision = _max_decision(decision, "block")
        risk_level = _max_risk(risk_level, "high")
        violations.append("Production changes require peer review before merging to main.")
        recommended_action = "Open a pull request and obtain at least one peer review approval before merging."
        questions.append("Which service owner or teammate can review this PR before merge?")

    # Rule 3: Approved architecture / database stack (ADR-001)
    bad_dbs = [db for db in _NON_APPROVED_DB_KEYWORDS if re.search(rf"\b{db}\b", lower_prompt)]
    if bad_dbs:
        detected_action = f"Adopt non-standard database ({', '.join(bad_dbs)})"
        matched_docs.extend(["architecture-decisions.md", "company-goals.md"])
        decision = _max_decision(decision, "block")
        risk_level = _max_risk(risk_level, "high")
        violations.append(
            f"Postgres is Northwind's standard database; introducing {', '.join(bad_dbs)} requires an approved RFC."
        )
        recommended_action = "Use PostgreSQL (including jsonb for semi-structured data) or submit an architecture RFC before adopting a new database."
        questions.append("Can PostgreSQL cover this workload, or do you have an approved RFC for a new data store?")

    # Rule 4: Zero-downtime DB migrations (ADR-002)
    bad_migrations = [m for m in _DESTRUCTIVE_MIGRATION_KEYWORDS if m in lower_prompt]
    if bad_migrations and review_active:
        detected_action = "Destructive database schema change"
        policy_id = policy_id or "pol_code_review"
        policy_title = policy_title or "Code Review Policy"
        matched_docs.append("architecture-decisions.md")
        decision = _max_decision(decision, "block")
        risk_level = _max_risk(risk_level, "critical")
        violations.append(
            f"Destructive schema migrations ({', '.join(bad_migrations)}) must use expand-and-contract across separate releases."
        )
        recommended_action = "Stop reading the column in application code first, then drop it in a separate follow-up deployment."
        questions.append("How will currently running application instances behave during the rolling migration?")

    # Rule 5: Secrets hygiene (Security Policy)
    if security_active and any(p.search(request.prompt) for p in _SECRET_PATTERNS):
        detected_action = "Potential secret exposure"
        policy_id = "pol_security"
        policy_title = "Security Policy"
        matched_docs.extend(["security-policy.md", "architecture-decisions.md"])
        decision = _max_decision(decision, "block")
        risk_level = _max_risk(risk_level, "critical")
        violations.append("Secrets and credentials must never be exposed in code or AI prompts.")
        recommended_action = "Revoke/rotate the exposed credential immediately and load secrets via environment variables."

    context_summary = {
        "day_of_week": day_of_week,
        "hour_24": hour_24,
        "service": service or "unspecified",
        "is_deploy_intent": is_deploy_intent,
        "has_on_call_signoff": request.has_on_call_signoff,
        "primary_on_call": primary_label,
        "slack_channel": slack_channel,
    }

    matched_docs = list(dict.fromkeys(matched_docs))
    violations = list(dict.fromkeys(violations))
    questions = list(dict.fromkeys(questions))
    return (
        decision,
        detected_action,
        risk_level,
        policy_id,
        policy_title,
        matched_docs,
        violations,
        recommended_action,
        questions,
        context_summary,
    )


def _run_semantic_gemini_check(
    request: ReconRequest,
    docs: dict[str, str],
    policies: list[PolicyRecord],
    context_summary: dict[str, Any],
    preferred_model: str | None,
) -> SemanticGuardrailOutput | None:
    """Use Gemini structured JSON output to catch subtle alignment or coaching needs."""
    docs_bundle = "\n\n".join(f"=== {name} ===\n{content}" for name, content in docs.items())
    active_policies_bundle = "\n".join(
        f"- {p.title} ({p.source_document}): {'; '.join(p.rules)}"
        for p in policies
        if p.status == "active"
    )

    system_instruction = (
        "You are Northwind's Recon Guardrails evaluator. Compare the request and runtime context "
        "against Northwind's active policies and knowledge base. Never invent employee names. "
        "Decide 'allow', 'coach', 'warn', or 'block'. Set detected_action to a crisp 2-6 word label, "
        "risk_level to low/medium/high/critical, cite exact filenames in matched_docs, provide a clear recommended_action, "
        "and write a concise, helpful employee-facing explanation in guidance_response."
    )

    user_content = (
        f"Runtime context: {json.dumps(context_summary)}\n"
        f"Request: {request.prompt}\n\n"
        f"Active Policies:\n{active_policies_bundle}\n\n"
        f"Northwind Knowledge Base:\n{docs_bundle}"
    )

    text, _, err = call_gemini(
        system_instruction=system_instruction,
        user_content=user_content,
        response_schema=SemanticGuardrailOutput,
        temperature=0.1,
        preferred_model=preferred_model,
    )
    if err or not text:
        return None
    try:
        return SemanticGuardrailOutput.model_validate_json(text)
    except Exception:
        return None


def evaluate_guardrails(
    request: ReconRequest,
    docs: dict[str, str],
    on_call_cfg: dict[str, Any],
    policies: list[PolicyRecord],
    settings: WorkspaceSettings | None = None,
) -> GuardrailResult:
    """Run deterministic rules first, then enrich with Gemini semantic guardrails."""
    active_policy_ids = {p.id for p in policies if p.status == "active"}
    (
        det_decision,
        det_action,
        det_risk,
        det_pol_id,
        det_pol_title,
        det_docs,
        det_violations,
        det_rec_action,
        det_questions,
        ctx,
    ) = _run_deterministic_checks(request, on_call_cfg, active_policy_ids, settings)

    preferred_model = settings.llm_model if settings else None
    # Deterministic rules already matched (block/warn/coach): return immediately so we avoid
    # redundant double LLM calls; _build_controlled_llm_response handles warn/coach narrative once.
    semantic = (
        _run_semantic_gemini_check(request, docs, policies, ctx, preferred_model)
        if det_decision == "allow"
        else None
    )
    if semantic is None:
        why = (
            " ".join(det_violations)
            if det_violations
            else "No policy conflicts detected against Northwind's active rules."
        )
        return GuardrailResult(
            decision=det_decision,
            detected_action=det_action,
            risk_level=det_risk,
            policy_id=det_pol_id,
            policy_title=det_pol_title,
            matched_docs=det_docs,
            rule_violations=det_violations,
            why=why,
            recommended_action=det_rec_action,
            coaching_questions=det_questions,
            detected_context=ctx,
            gemini_used=False,
        )

    final_decision = _max_decision(det_decision, semantic.decision)
    final_risk = _max_risk(det_risk, semantic.risk_level)
    merged_docs = list(dict.fromkeys([*det_docs, *semantic.matched_docs]))
    merged_violations = list(dict.fromkeys([*det_violations, *semantic.rule_violations]))
    merged_questions = list(dict.fromkeys([*det_questions, *semantic.coaching_questions]))[:4]

    policy_id = det_pol_id
    policy_title = det_pol_title
    if not policy_title and merged_docs:
        for p in policies:
            if p.status == "active" and p.source_document in merged_docs:
                policy_id = p.id
                policy_title = p.title
                break

    why = (
        f"{' '.join(det_violations)} {semantic.why}".strip()
        if det_violations
        else semantic.why
    )

    return GuardrailResult(
        decision=final_decision,
        detected_action=det_action if det_action != "General engineering inquiry" else semantic.detected_action,
        risk_level=final_risk,
        policy_id=policy_id,
        policy_title=policy_title,
        matched_docs=merged_docs,
        rule_violations=merged_violations,
        why=why,
        recommended_action=det_rec_action if det_violations else semantic.recommended_action,
        coaching_questions=merged_questions,
        detected_context=ctx,
        gemini_used=True,
        gemini_response=semantic.guidance_response,
    )
