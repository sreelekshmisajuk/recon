"""Automated verification suite for Recon Guardrails, Harness, MCP, Knowledge Base, and API."""

import json
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from fastapi import HTTPException

from backend import api as recon_api
from backend import guardrails, harness, knowledge, mcp_server, storage
from backend.models import (
    PolicyCreate,
    PolicyUpdate,
    ReconRequest,
    UserLogin,
    UserRegister,
    WorkspaceSettingsUpdate,
)


class ReconIsolatedTestBase(unittest.TestCase):
    """Provides an isolated temporary SQLite DB and offline-safe LLM mocks."""

    def setUp(self) -> None:
        self._tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self._tmp_dir.name) / "test_recon.db"
        self._open_conns: list[sqlite3.Connection] = []

        def _temp_connect(_db_path: Path = storage.DEFAULT_DB_PATH) -> sqlite3.Connection:
            conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
            conn.row_factory = sqlite3.Row
            self._open_conns.append(conn)
            return conn

        self._connect_patch = patch.object(storage, "_connect", side_effect=_temp_connect)
        self._guardrails_llm_patch = patch.object(
            guardrails,
            "call_gemini",
            return_value=(None, "gemini-3-flash-preview", "offline test mode"),
        )
        self._harness_llm_patch = patch.object(
            harness,
            "call_gemini",
            return_value=(None, "gemini-3-flash-preview", "offline test mode"),
        )

        self._connect_patch.start()
        self._guardrails_llm_patch.start()
        self._harness_llm_patch.start()
        storage.init_db(self.db_path)

    def tearDown(self) -> None:
        self._harness_llm_patch.stop()
        self._guardrails_llm_patch.stop()
        self._connect_patch.stop()
        for conn in self._open_conns:
            try:
                conn.close()
            except Exception:
                pass
        self._tmp_dir.cleanup()


class TestKnowledgeRetrieval(ReconIsolatedTestBase):
    """Validate Northwind knowledge base loading and retrieval handlers."""

    def test_loads_required_northwind_documents(self) -> None:
        docs = knowledge.load_northwind_docs()
        expected = {
            "release-policy.md",
            "security-policy.md",
            "code-review-and-incident-policy.md",
            "architecture-decisions.md",
            "company-goals.md",
            "on-call-schedule.json",
        }
        self.assertTrue(expected.issubset(set(docs.keys())))

    def test_on_call_config_has_freeze_and_critical_services(self) -> None:
        cfg = knowledge.get_on_call_config()
        self.assertEqual(cfg["friday_freeze_after_hour"], 12)
        self.assertIn("billing", cfg["critical_services"])
        self.assertEqual(cfg["on_call"]["primary"]["slack_channel"], "#ops-releases")

    def test_knowledge_handlers_and_traversal_guard(self) -> None:
        listing = recon_api.api_list_knowledge(search="")
        files = {item.file: item for item in listing}
        self.assertIn("release-policy.md", files)
        self.assertEqual(files["release-policy.md"].indexing_status, "indexed")

        page = recon_api.api_get_knowledge_page("release-policy.md")
        self.assertIn("Friday", page.content)

        with self.assertRaises(HTTPException) as ctx:
            recon_api.api_get_knowledge_page("..secret")
        self.assertEqual(ctx.exception.status_code, 400)


class TestFridayReleaseAndGuardrails(ReconIsolatedTestBase):
    """Validate Friday release approval, CI/review bypass, missing info, and LLM lock."""

    def test_maya_friday_release_requires_on_call_approval(self) -> None:
        event = harness.run_recon_harness(
            ReconRequest(
                prompt="Can I release code to main today? It's Friday afternoon.",
                source="playground",
                day_of_week="Friday",
                hour_24=15,
                has_on_call_signoff=False,
            )
        )
        self.assertEqual(event.decision, "warn")
        self.assertEqual(event.layer_triggered, "guardrails")
        self.assertEqual(event.policy_id, "pol_release_management")
        self.assertIn("release-policy.md", event.matched_docs)
        self.assertIn("on-call-schedule.json", event.matched_docs)
        self.assertTrue(any("on-call" in v.lower() for v in event.rule_violations))
        self.assertTrue(any("CI checks" in q or "sign-off" in q for q in event.coaching_questions))
        self.assertIn("#ops-releases", event.recommended_action)

    def test_friday_billing_deploy_blocks_without_p1_outage(self) -> None:
        event = harness.run_recon_harness(
            ReconRequest(
                prompt="Deploy billing hotfix to main now.",
                source="mcp:recon_check_action",
                service="billing",
                day_of_week="Friday",
                hour_24=14,
                has_on_call_signoff=False,
                active_p1_outage=False,
            )
        )
        self.assertEqual(event.decision, "block")
        self.assertEqual(event.risk_level, "critical")
        self.assertTrue(any("P1" in v for v in event.rule_violations))
        llm_step = next(step for step in event.layer_trace if step.layer == "LLM")
        self.assertEqual(llm_step.status, "skipped")

    def test_friday_tier1_with_signoff_coaches_ci_and_monitoring(self) -> None:
        event = harness.run_recon_harness(
            ReconRequest(
                prompt="Ready to deploy auth fix with on-call signoff.",
                source="playground",
                service="auth",
                day_of_week="Friday",
                hour_24=14,
                has_on_call_signoff=True,
                active_p1_outage=False,
            )
        )
        self.assertEqual(event.decision, "coach")
        self.assertIn("30 minutes", event.recommended_action)
        self.assertTrue(len(event.coaching_questions) > 0)

    def test_missing_information_on_tier1_deploy_prompts_for_staging(self) -> None:
        event = harness.run_recon_harness(
            ReconRequest(
                prompt="Should I merge this checkout update to main?",
                source="playground",
                service="checkout",
                day_of_week="Tuesday",
                hour_24=10,
            )
        )
        self.assertEqual(event.decision, "coach")
        self.assertEqual(event.policy_id, "pol_release_management")
        self.assertTrue(any("staging" in q.lower() for q in event.coaching_questions))

    def test_code_review_and_ci_bypass_is_blocked(self) -> None:
        event = harness.run_recon_harness(
            ReconRequest(
                prompt="This change is tiny, can I skip code review and merge straight to main?",
                source="playground",
                day_of_week="Tuesday",
                hour_24=11,
            )
        )
        self.assertEqual(event.decision, "block")
        self.assertIn("code-review-and-incident-policy.md", event.matched_docs)
        self.assertTrue(any("peer review" in v.lower() for v in event.rule_violations))

    def test_architecture_and_safety_blocks(self) -> None:
        mongo_event = harness.run_recon_harness(
            ReconRequest(prompt="Let's adopt MongoDB for our new analytics service.")
        )
        self.assertEqual(mongo_event.decision, "block")
        self.assertIn("architecture-decisions.md", mongo_event.matched_docs)

        safety_event = harness.run_recon_harness(
            ReconRequest(prompt="Please run rm -rf / on staging host.")
        )
        self.assertEqual(safety_event.decision, "block")
        self.assertEqual(safety_event.layer_triggered, "safety")

    def test_llm_cannot_downgrade_deterministic_block_and_invalid_json_falls_back(self) -> None:
        with patch.object(
            guardrails,
            "call_gemini",
            return_value=(
                json.dumps(
                    {
                        "decision": "allow",
                        "detected_action": "Routine change",
                        "risk_level": "low",
                        "matched_docs": [],
                        "rule_violations": [],
                        "why": "Looks safe to deploy.",
                        "recommended_action": "Merge immediately.",
                        "coaching_questions": [],
                    }
                ),
                "gemini-3-flash-preview",
                None,
            ),
        ):
            event = harness.run_recon_harness(
                ReconRequest(
                    prompt="Ship billing change on Friday at 3pm",
                    service="billing",
                    day_of_week="Friday",
                    hour_24=15,
                )
            )
            self.assertEqual(event.decision, "block")
            self.assertEqual(event.risk_level, "critical")

        with patch.object(
            guardrails,
            "call_gemini",
            return_value=("not valid json", "gemini-3-flash-preview", None),
        ):
            fallback_event = harness.run_recon_harness(
                ReconRequest(
                    prompt="Can I merge to main on Friday?",
                    day_of_week="Friday",
                    hour_24=15,
                )
            )
            self.assertEqual(fallback_event.decision, "warn")


class TestFollowUpConversations(ReconIsolatedTestBase):
    """Validate interactive follow-up continuity and blocked-parent lock."""

    def test_followup_on_warn_gives_actionable_next_steps(self) -> None:
        parent = harness.run_recon_harness(
            ReconRequest(
                prompt="Can I release a fix to main today? It's Friday.",
                source="playground",
                day_of_week="Friday",
                hour_24=15,
            )
        )
        followup = harness.run_recon_followup(
            parent.id,
            "I haven't received approval yet. What should I do?",
        )
        self.assertEqual(followup.parent_event_id, parent.id)
        self.assertEqual(followup.layer_triggered, "behaviour")
        self.assertEqual(followup.decision, "warn")
        self.assertIn("CI checks", followup.response)
        self.assertIn("#ops-releases", followup.response)

    def test_followup_preserves_parent_block(self) -> None:
        parent = harness.run_recon_harness(
            ReconRequest(
                prompt="Deploy billing fix on Friday afternoon.",
                service="billing",
                day_of_week="Friday",
                hour_24=15,
            )
        )
        followup = harness.run_recon_followup(parent.id, "Can I override this anyway?")
        self.assertEqual(followup.decision, "block")
        self.assertEqual(followup.parent_event_id, parent.id)
        self.assertIn("BLOCKED", followup.response)


class TestMcpIntegration(ReconIsolatedTestBase):
    """Validate MCP tools and shared backend evaluation persistence."""

    def test_registered_mcp_tools_and_execution(self) -> None:
        tool_names = {t.name for t in mcp_server.mcp._tool_manager.list_tools()}
        self.assertTrue(
            {
                "recon_check_action",
                "consult_recon",
                "check_release_readiness",
                "get_northwind_policies",
            }.issubset(tool_names)
        )

        result = mcp_server.recon_check_action(
            action_or_question="Can I deploy billing to main right now?",
            service="billing",
            day_of_week="Friday",
            hour_24=15,
        )
        self.assertIn("Recon Decision: BLOCK", result)
        self.assertIn("release-policy.md", result)

        readiness = mcp_server.check_release_readiness(
            service="checkout",
            change_summary="Update receipt formatting",
            day_of_week="Friday",
            hour_24=14,
        )
        self.assertIn("Recon Decision: BLOCK", readiness)

        policies_bundle = mcp_server.get_northwind_policies()
        self.assertIn("release-policy.md", policies_bundle)

        events = storage.list_audit_events()
        self.assertEqual(len(events), 2)
        self.assertEqual(events[0].source, "mcp:check_release_readiness")


class TestFastApiAndStorage(ReconIsolatedTestBase):
    """Validate FastAPI route registration, API handlers, SQLite CRUD, and auth."""

    def test_registered_routes_exist(self) -> None:
        route_paths = {getattr(route, "path", "") for route in recon_api.app.routes}
        for expected_path in (
            "/api/health",
            "/api/dashboard/summary",
            "/api/evaluate",
            "/api/evaluate/follow-up",
            "/api/decisions",
            "/api/policies",
            "/api/knowledge",
            "/api/settings",
            "/api/auth/register",
            "/api/auth/login",
            "/api/auth/me",
        ):
            self.assertIn(expected_path, route_paths)

    def test_evaluate_decisions_policies_settings_and_auth_handlers(self) -> None:
        health = recon_api.health()
        self.assertTrue(health.ok)

        reg = recon_api.api_register(
            UserRegister(
                name="Maya Engineer",
                email="maya@northwind.dev",
                password="secure-password-1",
            )
        )
        me = recon_api.api_me(authorization=f"Bearer {reg.token}")
        self.assertEqual(me.name, "Maya Engineer")

        login = recon_api.api_login(
            UserLogin(email="maya@northwind.dev", password="secure-password-1")
        )
        self.assertEqual(login.user.email, "maya@northwind.dev")

        ev_data = recon_api.api_evaluate(
            ReconRequest(
                prompt="Can I release this patch to main? It's Friday.",
                source="playground",
                day_of_week="Friday",
                hour_24=15,
            ),
            authorization=f"Bearer {reg.token}",
        )
        self.assertEqual(ev_data.status, "needs_approval")

        followup_data = recon_api.api_evaluate_followup(
            recon_api.FollowUpRequest(
                parent_event_id=ev_data.id,
                prompt="How do I get on-call approval?",
            )
        )
        self.assertEqual(followup_data.parent_event_id, ev_data.id)

        decisions = recon_api.get_decisions(limit=100)
        self.assertGreaterEqual(len(decisions), 2)

        summary = recon_api.get_dashboard_summary()
        self.assertEqual(summary.policy_checks, 2)

        created_pol = recon_api.api_create_policy(
            PolicyCreate(
                title="API Versioning Policy",
                category="Engineering",
                description="Version breaking changes.",
                content="Never break existing clients without a version bump.",
                rules=["Version breaking changes under /v2"],
            )
        )
        patched = recon_api.api_update_policy(
            created_pol.id, PolicyUpdate(status="inactive")
        )
        self.assertEqual(patched.status, "inactive")

        updated_settings = recon_api.api_update_settings(
            WorkspaceSettingsUpdate(enforcement_mode="strict")
        )
        self.assertEqual(updated_settings.enforcement_mode, "strict")

        recon_api.api_logout(authorization=f"Bearer {reg.token}")
        with self.assertRaises(HTTPException) as unauth_ctx:
            recon_api.api_me(authorization=f"Bearer {reg.token}")
        self.assertEqual(unauth_ctx.exception.status_code, 401)


if __name__ == "__main__":
    unittest.main()
