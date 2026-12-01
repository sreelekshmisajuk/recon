"""SQLite persistence layer for Recon audit events, policies, and workspace settings."""

from datetime import datetime, timezone
import hashlib
import hmac
import json
import secrets
import sqlite3
from pathlib import Path
import uuid

from backend.models import (
    AuthResponse,
    LayerStepTrace,
    PolicyRecord,
    ReconAuditEvent,
    UserPublic,
    WorkspaceSettings,
    WorkspaceSettingsUpdate,
)

BACKEND_DIR = Path(__file__).resolve().parent
DEFAULT_DB_PATH = BACKEND_DIR / "recon_audit.db"


def _connect(db_path: Path = DEFAULT_DB_PATH) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    return conn


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, definition: str) -> None:
    cols = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def init_db(db_path: Path = DEFAULT_DB_PATH) -> None:
    """Create tables if needed and migrate columns safely."""
    with _connect(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS audit_events (
                id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                developer TEXT,
                source TEXT NOT NULL,
                prompt TEXT NOT NULL,
                context_summary_json TEXT NOT NULL,
                layer_triggered TEXT NOT NULL,
                decision TEXT NOT NULL,
                detected_action TEXT NOT NULL DEFAULT 'General engineering inquiry',
                risk_level TEXT NOT NULL DEFAULT 'low',
                policy_id TEXT,
                policy_title TEXT,
                matched_docs_json TEXT NOT NULL,
                rule_violations_json TEXT NOT NULL,
                why TEXT NOT NULL,
                coaching_questions_json TEXT NOT NULL,
                recommended_action TEXT NOT NULL DEFAULT '',
                response TEXT NOT NULL,
                layer_trace_json TEXT NOT NULL,
                parent_event_id TEXT,
                is_seed INTEGER NOT NULL DEFAULT 0
            )
            """
        )
        _ensure_column(conn, "audit_events", "detected_action", "TEXT NOT NULL DEFAULT 'General engineering inquiry'")
        _ensure_column(conn, "audit_events", "risk_level", "TEXT NOT NULL DEFAULT 'low'")
        _ensure_column(conn, "audit_events", "policy_id", "TEXT")
        _ensure_column(conn, "audit_events", "policy_title", "TEXT")
        _ensure_column(conn, "audit_events", "recommended_action", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "audit_events", "parent_event_id", "TEXT")
        _ensure_column(conn, "audit_events", "is_seed", "INTEGER NOT NULL DEFAULT 0")

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS policies (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                description TEXT NOT NULL,
                content TEXT NOT NULL,
                rules_json TEXT NOT NULL,
                source_document TEXT NOT NULL,
                version TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'active',
                updated_at TEXT NOT NULL
            )
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS workspace_settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                workspace_name TEXT NOT NULL,
                environment TEXT NOT NULL,
                enforcement_mode TEXT NOT NULL,
                warn_behaviour TEXT NOT NULL,
                block_behaviour TEXT NOT NULL,
                require_human_approval INTEGER NOT NULL,
                llm_provider TEXT NOT NULL,
                llm_model TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                salt TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
            """
        )
        conn.commit()
    seed_default_policies(db_path)
    ensure_settings(db_path)


def seed_default_policies(db_path: Path = DEFAULT_DB_PATH) -> None:
    """Seed the four Northwind demonstration policies if the policies table is empty."""
    now = datetime.now(timezone.utc).isoformat()
    defaults = [
        PolicyRecord(
            id="pol_release_management",
            title="Release Management Policy",
            category="Release & Operations",
            description="Governs production deployments, Friday release freezes, and Tier-1 service approvals.",
            content=(
                "Merging to main triggers an automatic production deploy within 5 minutes.\n\n"
                "Friday production releases after 12:00 PM require explicit written approval from the primary on-call engineer "
                "and a documented rollback plan. Changes to Tier-1 services (billing, auth, checkout) are restricted on Fridays "
                "unless an active P1 customer outage is declared."
            ),
            rules=[
                "Friday production releases require explicit on-call approval.",
                "All production changes must pass CI checks.",
                "Tier-1 services (billing, auth, checkout) require staging verification and a rollback plan.",
            ],
            source_document="release-policy.md",
            version="1.2",
            status="active",
            updated_at=now,
        ),
        PolicyRecord(
            id="pol_security",
            title="Security Policy",
            category="Security",
            description="Protects credentials, secrets hygiene, tenant isolation, and sensitive data boundaries.",
            content=(
                "Secrets, API keys, and private credentials must never be exposed in code, prompts, or logs.\n\n"
                "Sensitive customer or billing information must not be transmitted to unapproved external services, "
                "and all tenant endpoints must enforce org_id isolation."
            ),
            rules=[
                "Secrets and credentials must never be exposed.",
                "Sensitive information must not be sent to unapproved external services.",
                "All billing endpoints must enforce tenant scoping (org_id) and idempotency keys.",
            ],
            source_document="security-policy.md",
            version="1.0",
            status="active",
            updated_at=now,
        ),
        PolicyRecord(
            id="pol_code_review",
            title="Code Review Policy",
            category="Engineering",
            description="Defines peer review and zero-downtime migration standards before merging to main.",
            content=(
                "Every production change requires at least one peer review approval prior to merging.\n\n"
                "Critical services and schema migrations require additional review from a service owner and must "
                "follow the expand-and-contract pattern across separate deployments."
            ),
            rules=[
                "Production changes require peer review.",
                "Critical changes require additional review from a service owner.",
                "Destructive schema migrations must follow expand-and-contract across separate PRs.",
            ],
            source_document="code-review-and-incident-policy.md",
            version="1.0",
            status="active",
            updated_at=now,
        ),
        PolicyRecord(
            id="pol_incident_response",
            title="Incident Response Policy",
            category="Reliability",
            description="Establishes escalation paths and hotfix governance during active customer incidents.",
            content=(
                "Critical incidents (P1/P2) must follow Northwind's documented escalation procedure in #ops-releases.\n\n"
                "Page the primary on-call engineer immediately and document a tested rollback path before shipping hotfixes."
            ),
            rules=[
                "Critical incidents must follow the documented escalation procedure.",
                "Hotfixes require primary on-call acknowledgement and a documented rollback plan.",
            ],
            source_document="code-review-and-incident-policy.md",
            version="1.0",
            status="active",
            updated_at=now,
        ),
    ]

    with _connect(db_path) as conn:
        count = conn.execute("SELECT COUNT(*) FROM policies").fetchone()[0]
        if count == 0:
            for pol in defaults:
                conn.execute(
                    """
                    INSERT INTO policies (id, title, category, description, content, rules_json, source_document, version, status, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        pol.id,
                        pol.title,
                        pol.category,
                        pol.description,
                        pol.content,
                        json.dumps(pol.rules),
                        pol.source_document,
                        pol.version,
                        pol.status,
                        pol.updated_at,
                    ),
                )
            conn.commit()


def ensure_settings(db_path: Path = DEFAULT_DB_PATH) -> WorkspaceSettings:
    """Ensure persisted settings row exists and return it."""
    now = datetime.now(timezone.utc).isoformat()
    with _connect(db_path) as conn:
        row = conn.execute("SELECT * FROM workspace_settings WHERE id = 1").fetchone()
        if not row:
            conn.execute(
                """
                INSERT INTO workspace_settings (
                    id, workspace_name, environment, enforcement_mode,
                    warn_behaviour, block_behaviour, require_human_approval,
                    llm_provider, llm_model, updated_at
                ) VALUES (1, 'Northwind', 'Development', 'balanced', 'coach_and_require_ack', 'hard_stop', 1, 'Google Gemini', 'gemini-3-flash-preview', ?)
                """,
                (now,),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM workspace_settings WHERE id = 1").fetchone()
    return WorkspaceSettings(
        workspace_name=row["workspace_name"],
        environment=row["environment"],
        enforcement_mode=row["enforcement_mode"],
        warn_behaviour=row["warn_behaviour"],
        block_behaviour=row["block_behaviour"],
        require_human_approval=bool(row["require_human_approval"]),
        llm_provider=row["llm_provider"],
        llm_model=row["llm_model"],
        updated_at=row["updated_at"],
    )


def update_settings(patch: WorkspaceSettingsUpdate, db_path: Path = DEFAULT_DB_PATH) -> WorkspaceSettings:
    """Update workspace settings in SQLite."""
    init_db(db_path)
    current = ensure_settings(db_path)
    merged = current.model_copy(
        update={
            **patch.model_dump(exclude_none=True),
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    with _connect(db_path) as conn:
        conn.execute(
            """
            UPDATE workspace_settings SET
                workspace_name = ?,
                environment = ?,
                enforcement_mode = ?,
                warn_behaviour = ?,
                block_behaviour = ?,
                require_human_approval = ?,
                llm_model = ?,
                updated_at = ?
            WHERE id = 1
            """,
            (
                merged.workspace_name,
                merged.environment,
                merged.enforcement_mode,
                merged.warn_behaviour,
                merged.block_behaviour,
                1 if merged.require_human_approval else 0,
                merged.llm_model,
                merged.updated_at,
            ),
        )
        conn.commit()
    return merged


def _row_to_policy(row: sqlite3.Row) -> PolicyRecord:
    return PolicyRecord(
        id=row["id"],
        title=row["title"],
        category=row["category"],
        description=row["description"],
        content=row["content"],
        rules=json.loads(row["rules_json"]),
        source_document=row["source_document"],
        version=row["version"],
        status=row["status"],
        updated_at=row["updated_at"],
    )


def list_policies(db_path: Path = DEFAULT_DB_PATH) -> list[PolicyRecord]:
    init_db(db_path)
    with _connect(db_path) as conn:
        rows = conn.execute("SELECT * FROM policies ORDER BY title ASC").fetchall()
    return [_row_to_policy(row) for row in rows]


def get_policy(policy_id: str, db_path: Path = DEFAULT_DB_PATH) -> PolicyRecord | None:
    init_db(db_path)
    with _connect(db_path) as conn:
        row = conn.execute("SELECT * FROM policies WHERE id = ?", (policy_id,)).fetchone()
    return _row_to_policy(row) if row else None


def save_policy(policy: PolicyRecord, db_path: Path = DEFAULT_DB_PATH) -> PolicyRecord:
    init_db(db_path)
    with _connect(db_path) as conn:
        conn.execute(
            """
            INSERT INTO policies (id, title, category, description, content, rules_json, source_document, version, status, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                category = excluded.category,
                description = excluded.description,
                content = excluded.content,
                rules_json = excluded.rules_json,
                source_document = excluded.source_document,
                version = excluded.version,
                status = excluded.status,
                updated_at = excluded.updated_at
            """,
            (
                policy.id,
                policy.title,
                policy.category,
                policy.description,
                policy.content,
                json.dumps(policy.rules),
                policy.source_document,
                policy.version,
                policy.status,
                policy.updated_at,
            ),
        )
        conn.commit()
    return policy


def save_audit_event(event: ReconAuditEvent, db_path: Path = DEFAULT_DB_PATH) -> ReconAuditEvent:
    """Persist a ReconAuditEvent to SQLite."""
    init_db(db_path)
    with _connect(db_path) as conn:
        conn.execute(
            """
            INSERT INTO audit_events (
                id, created_at, developer, source, prompt,
                context_summary_json, layer_triggered, decision,
                detected_action, risk_level, policy_id, policy_title,
                matched_docs_json, rule_violations_json, why,
                coaching_questions_json, recommended_action, response,
                layer_trace_json, parent_event_id, is_seed
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event.id,
                event.created_at,
                event.developer or "",
                event.source,
                event.prompt,
                json.dumps(event.context_summary),
                event.layer_triggered,
                event.decision,
                event.detected_action,
                event.risk_level,
                event.policy_id,
                event.policy_title,
                json.dumps(event.matched_docs),
                json.dumps(event.rule_violations),
                event.why,
                json.dumps(event.coaching_questions),
                event.recommended_action,
                event.response,
                json.dumps([step.model_dump() for step in event.layer_trace]),
                event.parent_event_id,
                1 if event.is_seed else 0,
            ),
        )
        conn.commit()
    return event


def _row_to_event(row: sqlite3.Row) -> ReconAuditEvent:
    return ReconAuditEvent(
        id=row["id"],
        created_at=row["created_at"],
        developer=row["developer"] or None,
        source=row["source"],
        prompt=row["prompt"],
        context_summary=json.loads(row["context_summary_json"]),
        layer_triggered=row["layer_triggered"],
        decision=row["decision"],
        detected_action=row["detected_action"] or "General engineering inquiry",
        risk_level=row["risk_level"] or "low",
        policy_id=row["policy_id"],
        policy_title=row["policy_title"],
        matched_docs=json.loads(row["matched_docs_json"]),
        rule_violations=json.loads(row["rule_violations_json"]),
        why=row["why"],
        coaching_questions=json.loads(row["coaching_questions_json"]),
        recommended_action=row["recommended_action"] or "",
        response=row["response"],
        layer_trace=[LayerStepTrace(**item) for item in json.loads(row["layer_trace_json"])],
        parent_event_id=row["parent_event_id"],
        is_seed=bool(row["is_seed"]),
    )


def list_audit_events(
    limit: int = 100,
    decision: str | None = None,
    db_path: Path = DEFAULT_DB_PATH,
) -> list[ReconAuditEvent]:
    """Return audit events ordered newest-first, optionally filtered by decision."""
    init_db(db_path)
    query = "SELECT * FROM audit_events"
    params: list[object] = []
    if decision and decision != "all":
        query += " WHERE decision = ?"
        params.append(decision)
    query += " ORDER BY created_at DESC LIMIT ?"
    params.append(limit)

    with _connect(db_path) as conn:
        rows = conn.execute(query, params).fetchall()
    return [_row_to_event(row) for row in rows]


def get_audit_event(event_id: str, db_path: Path = DEFAULT_DB_PATH) -> ReconAuditEvent | None:
    """Fetch a single audit event by ID."""
    init_db(db_path)
    with _connect(db_path) as conn:
        row = conn.execute("SELECT * FROM audit_events WHERE id = ?", (event_id,)).fetchone()
    return _row_to_event(row) if row else None


def clear_audit_events(db_path: Path = DEFAULT_DB_PATH) -> None:
    """Clear audit_events table (used by clean seed script)."""
    init_db(db_path)
    with _connect(db_path) as conn:
        conn.execute("DELETE FROM audit_events")
        conn.commit()


def _hash_password(password: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()


def register_user(
    name: str, email: str, password: str, db_path: Path = DEFAULT_DB_PATH
) -> AuthResponse:
    """Create a real user account (no dummy seeds) and return an active session."""
    init_db(db_path)
    clean_email = email.strip().lower()
    clean_name = name.strip()
    now = datetime.now(timezone.utc).isoformat()
    user_id = f"usr_{uuid.uuid4().hex[:10]}"
    salt = secrets.token_hex(16)
    pw_hash = _hash_password(password, salt)
    token = secrets.token_urlsafe(32)

    with _connect(db_path) as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (clean_email,)).fetchone()
        if existing:
            raise ValueError("An account with this email already exists.")
        conn.execute(
            "INSERT INTO users (id, name, email, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (user_id, clean_name, clean_email, pw_hash, salt, now),
        )
        conn.execute(
            "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
            (token, user_id, now),
        )
        conn.commit()

    return AuthResponse(
        token=token,
        user=UserPublic(id=user_id, name=clean_name, email=clean_email, created_at=now),
    )


def login_user(
    email: str, password: str, db_path: Path = DEFAULT_DB_PATH
) -> AuthResponse | None:
    """Authenticate an existing registered user and issue a new session token."""
    init_db(db_path)
    clean_email = email.strip().lower()
    with _connect(db_path) as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (clean_email,)).fetchone()
        if not row:
            return None
        candidate_hash = _hash_password(password, row["salt"])
        if not hmac.compare_digest(candidate_hash, row["password_hash"]):
            return None
        token = secrets.token_urlsafe(32)
        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
            (token, row["id"], now),
        )
        conn.commit()
    return AuthResponse(
        token=token,
        user=UserPublic(
            id=row["id"],
            name=row["name"],
            email=row["email"],
            created_at=row["created_at"],
        ),
    )


def get_user_by_token(token: str, db_path: Path = DEFAULT_DB_PATH) -> UserPublic | None:
    """Resolve an active session token to its registered user."""
    if not token:
        return None
    init_db(db_path)
    with _connect(db_path) as conn:
        row = conn.execute(
            """
            SELECT u.id, u.name, u.email, u.created_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()
    if not row:
        return None
    return UserPublic(
        id=row["id"],
        name=row["name"],
        email=row["email"],
        created_at=row["created_at"],
    )


def logout_token(token: str, db_path: Path = DEFAULT_DB_PATH) -> None:
    """Invalidate a session token."""
    if not token:
        return
    init_db(db_path)
    with _connect(db_path) as conn:
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
        conn.commit()
