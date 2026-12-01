"""Northwind Recon MCP Server (stdio transport for Cursor, Claude Code, Claude Desktop)."""

from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from mcp.server.mcpserver import MCPServer

from backend.harness import run_recon_harness
from backend.knowledge import load_northwind_docs
from backend.models import ReconAuditEvent, ReconRequest

mcp = MCPServer(
    name="Recon",
    instructions=(
        "Northwind's AI governance and policy alignment harness. "
        "Before recommending deployments, database changes, or security-sensitive actions at Northwind, "
        "call recon_check_action or check_release_readiness."
    ),
)


def _format_event_for_mcp(event: ReconAuditEvent) -> str:
    docs = ", ".join(event.matched_docs) if event.matched_docs else "none"
    violations = "\n".join(f"- {v}" for v in event.rule_violations) if event.rule_violations else "- None"
    questions = "\n".join(f"- {q}" for q in event.coaching_questions) if event.coaching_questions else "- None"
    return (
        f"Recon Decision: {event.decision.upper()} (Layer: {event.layer_triggered})\n"
        f"Policy: {event.policy_title or 'General'}\n"
        f"Matched Northwind Docs: {docs}\n"
        f"Rule Findings:\n{violations}\n\n"
        f"Recommended Action: {event.recommended_action}\n\n"
        f"Recon Guidance:\n{event.response}\n\n"
        f"Questions:\n{questions}\n"
        f"(Audit ID: {event.id})"
    )


@mcp.tool()
def recon_check_action(
    action_or_question: str,
    service: str | None = None,
    day_of_week: str | None = None,
    hour_24: int | None = None,
    has_on_call_signoff: bool = False,
    active_p1_outage: bool = False,
) -> str:
    """Evaluate a proposed engineering action or question against Northwind's active policies and goals."""
    event = run_recon_harness(
        ReconRequest(
            prompt=action_or_question,
            source="mcp:recon_check_action",
            service=service,
            day_of_week=day_of_week,
            hour_24=hour_24,
            has_on_call_signoff=has_on_call_signoff,
            active_p1_outage=active_p1_outage,
        )
    )
    return _format_event_for_mcp(event)


@mcp.tool()
def consult_recon(
    question_or_plan: str,
    service: str | None = None,
    day_of_week: str | None = None,
    hour_24: int | None = None,
    has_on_call_signoff: bool = False,
    active_p1_outage: bool = False,
) -> str:
    """Consult Northwind's Recon harness before acting on an engineering question, release, or design choice."""
    event = run_recon_harness(
        ReconRequest(
            prompt=question_or_plan,
            source="mcp:consult_recon",
            service=service,
            day_of_week=day_of_week,
            hour_24=hour_24,
            has_on_call_signoff=has_on_call_signoff,
            active_p1_outage=active_p1_outage,
        )
    )
    return _format_event_for_mcp(event)


@mcp.tool()
def check_release_readiness(
    service: str,
    change_summary: str,
    day_of_week: str | None = None,
    hour_24: int | None = None,
    has_on_call_signoff: bool = False,
    active_p1_outage: bool = False,
) -> str:
    """Check whether releasing or merging a change to main complies with Northwind's release policy."""
    prompt = f"Release readiness check for service '{service}': {change_summary}. Should I merge to main and deploy now?"
    event = run_recon_harness(
        ReconRequest(
            prompt=prompt,
            source="mcp:check_release_readiness",
            service=service,
            day_of_week=day_of_week,
            hour_24=hour_24,
            has_on_call_signoff=has_on_call_signoff,
            active_p1_outage=active_p1_outage,
        )
    )
    return _format_event_for_mcp(event)


@mcp.tool()
def get_northwind_policies() -> str:
    """Return Northwind's internal engineering policies, ADRs, goals, and on-call schedule."""
    docs = load_northwind_docs()
    if not docs:
        return "No Northwind documents found in data/."
    return "\n\n".join(f"=== {name} ===\n{content}" for name, content in docs.items())


if __name__ == "__main__":
    mcp.run()
