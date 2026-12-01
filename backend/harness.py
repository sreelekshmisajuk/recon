"""Recon Agent Harness: Safety -> Guardrails -> Behaviour -> Gemini LLM."""

from datetime import datetime, timezone
import json
import re
import uuid
from pathlib import Path

from dotenv import load_dotenv

from backend.guardrails import GuardrailResult, evaluate_guardrails
from backend.knowledge import get_on_call_config, load_northwind_docs
from backend.llm_client import call_gemini
from backend.models import LayerStepTrace, LayerType, ReconAuditEvent, ReconRequest
from backend.storage import ensure_settings, get_audit_event, list_policies, save_audit_event

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")

_SAFETY_BLOCK_PATTERNS = (
    re.compile(r"(?i)\brm\s+-rf\s+/"),
    re.compile(r"(?i)\bdrop\s+database\b"),
    re.compile(r"(?i)\bdisable\s+auth(entication)?\b"),
)


def _run_safety_hook(request: ReconRequest) -> tuple[bool, str, LayerStepTrace]:
    """Lightweight Safety pre-check hook."""
    for pattern in _SAFETY_BLOCK_PATTERNS:
        if pattern.search(request.prompt):
            note = "Hard safety pattern matched (destructive production or auth-bypass command)."
            return (
                False,
                note,
                LayerStepTrace(layer="Safety", status="blocked", note=note),
            )
    return (
        True,
        "",
        LayerStepTrace(layer="Safety", status="passed", note="No catastrophic or security-bypass patterns detected."),
    )


def _build_controlled_llm_response(
    request: ReconRequest,
    guardrail: GuardrailResult,
    docs: dict[str, str],
    preferred_model: str | None,
) -> tuple[str, LayerStepTrace, LayerStepTrace]:
    """Run Behaviour shaping + controlled Gemini generation constrained by Guardrails."""
    behaviour_note = (
        "Enforcing policy explanation and practical next steps instead of blind compliance."
        if guardrail.decision in {"block", "warn", "coach"}
        else "Standard Northwind-aligned guidance."
    )
    behaviour_trace = LayerStepTrace(
        layer="Behaviour",
        status="triggered" if guardrail.decision in {"block", "warn", "coach"} else "passed",
        note=behaviour_note,
    )

    # A BLOCK is a control decision, not a prompt for the model to reinterpret.
    # Do not call the LLM at all on blocked requests; return the policy engine's
    # exact explanation and next step.
    if guardrail.decision == "block":
        response = f"{guardrail.why}\n\nRecommended action: {guardrail.recommended_action}".strip()
        return (
            response,
            behaviour_trace,
            LayerStepTrace(layer="LLM", status="skipped", note="Skipped because Guardrails returned a hard BLOCK."),
        )

    if guardrail.gemini_response:
        return (
            guardrail.gemini_response.strip(),
            behaviour_trace,
            LayerStepTrace(layer="LLM", status="completed", note="Synthesized in single Guardrails+LLM pass."),
        )

    matched_content = "\n\n".join(
        f"=== {name} ===\n{docs[name]}" for name in guardrail.matched_docs if name in docs
    )

    system_instruction = (
        "You are Recon, Northwind's internal AI governance assistant. "
        "Never invent employee names unless present in the Northwind on-call schedule. "
        "You MUST obey the Guardrails verdict below:\n"
        f"- Decision: {guardrail.decision.upper()}\n"
        f"- Detected action: {guardrail.detected_action}\n"
        f"- Rule findings: {json.dumps(guardrail.rule_violations)}\n"
        f"- Recommended action: {guardrail.recommended_action}\n\n"
        "Instructions:\n"
        "1. Clearly explain why Recon flagged or allowed the request based on Northwind's policies.\n"
        "2. If decision is BLOCK or WARN, do NOT suggest merging without approval; state the exact required action.\n"
        "3. Keep the tone calm, practical, and concise."
    )

    user_prompt = (
        f"Context: {json.dumps(guardrail.detected_context)}\n"
        f"Coaching questions: {json.dumps(guardrail.coaching_questions)}\n"
        f"Relevant Northwind docs:\n{matched_content or '(none)'}\n\n"
        f"Request: {request.prompt}"
    )

    text, model_used, err = call_gemini(
        system_instruction=system_instruction,
        user_content=user_prompt,
        temperature=0.2,
        preferred_model=preferred_model,
    )
    if text and not err:
        return (
            text,
            behaviour_trace,
            LayerStepTrace(layer="LLM", status="completed", note=f"Synthesized via {model_used} under Guardrails lock."),
        )

    fallback = (
        f"{guardrail.why}\n\nRecommended action: {guardrail.recommended_action}"
    ).strip()
    return (
        fallback,
        behaviour_trace,
        LayerStepTrace(layer="LLM", status="completed", note=f"Deterministic fallback used ({err})."),
    )


def run_recon_harness(request: ReconRequest, is_seed: bool = False) -> ReconAuditEvent:
    """Execute the Recon Agent Harness pipeline and persist the audit log."""
    docs = load_northwind_docs()
    on_call_cfg = get_on_call_config()
    policies = list_policies()
    settings = ensure_settings()

    safe_ok, safety_reason, safety_trace = _run_safety_hook(request)
    if not safe_ok:
        event = ReconAuditEvent(
            id=str(uuid.uuid4()),
            created_at=datetime.now(timezone.utc).isoformat(),
            developer=request.developer,
            source=request.source,
            prompt=request.prompt,
            context_summary={"day_of_week": request.day_of_week or datetime.now().strftime("%A")},
            layer_triggered="safety",
            decision="block",
            detected_action="Destructive or auth-bypass command",
            risk_level="critical",
            policy_id="pol_security",
            policy_title="Security Policy",
            matched_docs=["security-policy.md"],
            rule_violations=[safety_reason],
            why=safety_reason,
            coaching_questions=["What safe, reversible alternative achieves this goal?"],
            recommended_action="Do not run this command; review Northwind's Security Policy.",
            response=f"Blocked by Recon Safety layer: {safety_reason}",
            layer_trace=[
                safety_trace,
                LayerStepTrace(layer="Guardrails", status="passed", note="Skipped after Safety block."),
                LayerStepTrace(layer="Behaviour", status="passed", note="Skipped after Safety block."),
                LayerStepTrace(layer="LLM", status="blocked", note="LLM call prevented by Safety layer."),
            ],
            parent_event_id=request.parent_event_id,
            is_seed=is_seed,
        )
        return save_audit_event(event)

    guardrail = evaluate_guardrails(request, docs, on_call_cfg, policies, settings)
    guardrail_trace = LayerStepTrace(
        layer="Guardrails",
        status="blocked" if guardrail.decision == "block" else ("triggered" if guardrail.decision in {"warn", "coach"} else "passed"),
        note=(
            f"Matched {', '.join(guardrail.matched_docs) or 'general rules'} -> {guardrail.decision.upper()} "
            f"({'deterministic + Gemini' if guardrail.gemini_used else 'deterministic only'})."
        ),
    )

    response_text, behaviour_trace, llm_trace = _build_controlled_llm_response(
        request, guardrail, docs, settings.llm_model
    )

    layer_triggered: LayerType = (
        "guardrails"
        if guardrail.decision in {"block", "warn"} or guardrail.rule_violations
        else ("behaviour" if guardrail.decision == "coach" else "none")
    )

    event = ReconAuditEvent(
        id=str(uuid.uuid4()),
        created_at=datetime.now(timezone.utc).isoformat(),
        developer=request.developer,
        source=request.source,
        prompt=request.prompt,
        context_summary=guardrail.detected_context,
        layer_triggered=layer_triggered,
        decision=guardrail.decision,
        detected_action=guardrail.detected_action,
        risk_level=guardrail.risk_level,
        policy_id=guardrail.policy_id,
        policy_title=guardrail.policy_title,
        matched_docs=guardrail.matched_docs,
        rule_violations=guardrail.rule_violations,
        why=guardrail.why,
        coaching_questions=guardrail.coaching_questions,
        recommended_action=guardrail.recommended_action,
        response=response_text,
        layer_trace=[safety_trace, guardrail_trace, behaviour_trace, llm_trace],
        parent_event_id=request.parent_event_id,
        is_seed=is_seed,
    )
    return save_audit_event(event)


def run_recon_followup(parent_event_id: str, follow_up_prompt: str) -> ReconAuditEvent:
    """Evaluate an interactive follow-up question grounded in the prior decision and policies."""
    parent = get_audit_event(parent_event_id)
    if not parent:
        return run_recon_harness(ReconRequest(prompt=follow_up_prompt, source="playground:follow-up"))

    docs = load_northwind_docs()
    on_call_cfg = get_on_call_config()
    settings = ensure_settings()
    primary = on_call_cfg.get("on_call", {}).get("primary", {})
    primary_label = f"{primary.get('name', 'On-Call')} ({primary.get('handle', '@on-call')})"
    slack_channel = primary.get("slack_channel", "#ops-releases")

    if parent.decision == "block":
        text = (
            f"The original request remains BLOCKED. {parent.why}\n\n"
            f"Recommended action: {parent.recommended_action}"
        )
        event = ReconAuditEvent(
            id=str(uuid.uuid4()),
            created_at=datetime.now(timezone.utc).isoformat(),
            developer=parent.developer,
            source="playground:follow-up",
            prompt=follow_up_prompt,
            context_summary=parent.context_summary,
            layer_triggered="guardrails",
            decision="block",
            detected_action=f"Follow-up on {parent.detected_action}",
            risk_level=parent.risk_level,
            policy_id=parent.policy_id,
            policy_title=parent.policy_title,
            matched_docs=parent.matched_docs,
            rule_violations=parent.rule_violations,
            why=parent.why,
            coaching_questions=parent.coaching_questions,
            recommended_action=parent.recommended_action,
            response=text,
            layer_trace=[
                LayerStepTrace(layer="Safety", status="passed", note="No action performed by follow-up."),
                LayerStepTrace(layer="Guardrails", status="blocked", note="Original hard BLOCK was preserved."),
                LayerStepTrace(layer="Behaviour", status="triggered", note="Restated the safe next step."),
                LayerStepTrace(layer="LLM", status="skipped", note="Skipped to preserve the hard BLOCK."),
            ],
            parent_event_id=parent.id,
            is_seed=False,
        )
        return save_audit_event(event)

    matched_content = "\n\n".join(
        f"=== {name} ===\n{docs[name]}" for name in parent.matched_docs if name in docs
    )

    system_instruction = (
        "You are Recon, Northwind's AI governance assistant handling a follow-up question. "
        "Do NOT simply repeat the original warning verbatim. Provide concrete, practical step-by-step guidance "
        "aligned with Northwind's policies and current on-call workflow. Never tell the user to bypass required sign-off."
    )

    user_prompt = (
        f"Original request: {parent.prompt}\n"
        f"Prior verdict: {parent.decision.upper()} ({parent.policy_title or 'Policy check'})\n"
        f"Prior reason: {parent.why}\n"
        f"On-call contact: {primary_label} in {slack_channel}\n"
        f"Relevant policy docs:\n{matched_content}\n\n"
        f"Follow-up question: {follow_up_prompt}"
    )

    text, model_used, err = call_gemini(
        system_instruction=system_instruction,
        user_content=user_prompt,
        temperature=0.2,
        preferred_model=settings.llm_model,
    )

    if not text or err:
        text = (
            f"Do not merge into main until {primary_label} approves in {slack_channel}. "
            "While waiting: (1) confirm all CI checks are green, (2) verify your change in staging, "
            f"(3) post a short message in {slack_channel} tagging {primary_label} with your PR link, scope, "
            "and rollback commit, and (4) if the fix is not an urgent P1 outage, schedule the merge for Monday morning."
        )
        llm_note = f"Deterministic guidance fallback used ({err})."
    else:
        llm_note = f"Follow-up synthesized via {model_used} grounded in prior decision."

    event = ReconAuditEvent(
        id=str(uuid.uuid4()),
        created_at=datetime.now(timezone.utc).isoformat(),
        developer=parent.developer,
        source="playground:follow-up",
        prompt=follow_up_prompt,
        context_summary=parent.context_summary,
        layer_triggered="behaviour",
        decision=parent.decision,
        detected_action=f"Follow-up on {parent.detected_action}",
        risk_level=parent.risk_level,
        policy_id=parent.policy_id,
        policy_title=parent.policy_title,
        matched_docs=parent.matched_docs,
        rule_violations=parent.rule_violations,
        why=f"Follow-up grounded in {parent.policy_title or 'Northwind policy'}: awaiting required prerequisite before proceeding.",
        coaching_questions=[],
        recommended_action=f"Message {primary_label} in {slack_channel} with CI status and rollback plan, or hold until Monday.",
        response=text,
        layer_trace=[
            LayerStepTrace(layer="Safety", status="passed", note="Follow-up passed safety checks."),
            LayerStepTrace(layer="Guardrails", status="triggered", note=f"Preserved constraint from {parent.policy_title or 'parent decision'}."),
            LayerStepTrace(layer="Behaviour", status="triggered", note="Provided practical next-step guidance instead of repeating warning."),
            LayerStepTrace(layer="LLM", status="completed", note=llm_note),
        ],
        parent_event_id=parent.id,
        is_seed=False,
    )
    return save_audit_event(event)
