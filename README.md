# Recon — Northwind AI Governance & Guardrails Platform

Recon sits between employees and their AI assistants. Accessed through an **MCP server** (`backend/mcp_server.py`) inside tools like Claude Code, Cursor, or Claude Desktop—and backed by a **Python LLM harness** (`backend/harness.py`) and a **React governance dashboard** (`frontend/`)—Recon ensures AI interactions reflect Northwind's written policies, architecture decisions, and engineering goals.

```text
Employee (Claude Code / Cursor / Claude Desktop)
  │
  ▼ (MCP stdio)
Recon MCP Server (backend/mcp_server.py)
  │  tools: recon_check_action, consult_recon, check_release_readiness, get_northwind_policies
  ▼
Recon Agent Harness (backend/harness.py)
  ├── 1. Safety      (Pre-check hook)
  ├── 2. Guardrails  (Built deeply: deterministic policy + Gemini structured checks)
  ├── 3. Behaviour   (Coaching & follow-up hook)
  └── 4. LLM         (Google Gemini constrained by Guardrails verdict)
  │
  ▼ (SQLite audit/policies/settings + FastAPI on :3001)
Enterprise AI Governance Dashboard (React + TS + Vite + Tailwind + @beui + Zustand + TanStack Query)
```

---

## Project Structure

* `data/` — Northwind's internal knowledge base:
  * [release-policy.md](data/release-policy.md) — Merging to `main` auto-deploys; Friday freeze after 12:00 PM; Tier-1 (`billing`, `auth`, `checkout`) approvals.
  * [security-policy.md](data/security-policy.md) — Secrets hygiene, external data boundaries, and tenant isolation (`org_id`).
  * [code-review-and-incident-policy.md](data/code-review-and-incident-policy.md) — Peer review requirements and P1/P2 escalation procedures.
  * [architecture-decisions.md](data/architecture-decisions.md) — ADR-001 (FastAPI/Node + PostgreSQL), ADR-002 (zero-downtime expand-and-contract migrations), ADR-003 (secrets & idempotency).
  * [company-goals.md](data/company-goals.md) — Q4 priorities (zero weekend outages, unified stack, engineers own decisions).
  * [on-call-schedule.json](data/on-call-schedule.json) — Freeze hour, critical services, and on-call escalation channel (`#ops-releases`).
* `backend/` — Python MCP server (`mcp_server.py`), Recon harness (`harness.py`, `guardrails.py`), SQLite persistence (`storage.py`), demo seed script (`seed.py`), and FastAPI server (`api.py`).
* `frontend/` — Vite + React + TypeScript enterprise UI using **beUI** (`@beui` primitives), **Zustand**, and **TanStack Query**.

---

## How to Run

### 1. Configure Environment
Ensure `.env` in the project root contains your Google Gemini key (deterministic rules and fallback guidance still operate if no key is configured):
```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3-flash-preview
```

### 2. Install Backend Dependencies, Seed Demo Data & Start API (Port `3001`)
```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
backend\.venv\Scripts\python.exe backend\seed.py
backend\.venv\Scripts\uvicorn.exe backend.api:app --reload --port 3001
```

### 3. Start the Frontend UI (Port `5173`)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### 4. Connect the MCP Server to Claude Desktop / Cursor / Claude Code
Register `backend/mcp_server.py` in Claude Code or add it to your MCP client config:
```powershell
claude mcp add recon -- "c:\Users\sreeh\OneDrive\Desktop\recon\backend\.venv\Scripts\python.exe" "c:\Users\sreeh\OneDrive\Desktop\recon\backend\mcp_server.py"
```

---

## Layer Deep Dive: Guardrails (Built in Full)

Implemented in [backend/guardrails.py](backend/guardrails.py) and enforced in [backend/harness.py](backend/harness.py):

1. **Runtime Context Extraction:** Resolves day of week (including natural-language clues like `"It's Friday"`), hour of day, target service (`billing`, `auth`, `checkout`), deploy/review/DB intent, and on-call sign-off status.
2. **Deterministic Code-Level Policy Engine (Cannot Be Prompt-Injected):**
   * Enforces active policies stored in SQLite (`pol_release_management`, `pol_security`, `pol_code_review`, `pol_incident_response`).
   * Blocks Friday afternoon (`>= 12:00`) deploys to Tier-1 services (`billing`, `auth`, `checkout`) without on-call sign-off, and warns/requires approval for general Friday production merges.
   * Flags ADR-001 non-approved databases (`MongoDB`, `DynamoDB`, etc.) and blocks ADR-002 destructive migrations (`DROP COLUMN`, `TRUNCATE`), code review bypasses, and ADR-003 exposed secrets.
   * Respects workspace `enforcement_mode` (`strict`, `balanced`, `advisory`) persisted in Settings.
3. **Gemini Semantic Guardrail Check:** Evaluates the request against active policies and `data/` pages using structured JSON output (`SemanticGuardrailOutput`) to catch nuanced conflicts.
4. **Severity Lock (`allow < coach < warn < block`):** Deterministic blocks cannot be downgraded by the LLM. Gemini's final explanation receives the locked verdict as a hard constraint so it never gives `"just merge to main"` advice when Guardrails flagged a conflict.

---

## How I Would Approach the Other Two Layers

### 1. Safety Layer (Approach & Design)
Currently implemented as a lightweight regex pre-check hook (`_run_safety_hook` in `backend/harness.py`). In production, I would build it as a dedicated hard boundary before any LLM or tool execution:
* **Secret & PII Redaction:** Run entropy + token scanners on inputs and outputs so credentials or customer billing records never reach external LLM APIs.
* **Action & Blast-Radius Gating:** Classify requested MCP actions by environment (`local`, `staging`, `prod`) and reversibility; require signed approval tokens from Slack/PagerDuty before allowing destructive operations.
* **Prompt-Injection Isolation:** Separate untrusted repository/issue text from system instructions and strip privileged tool calls when untrusted content attempts overrides.

### 2. Behaviour Layer (Approach & Design)
Currently implemented as a response-shaping directive and contextual follow-up engine (`_build_controlled_llm_response` and `run_recon_followup` in `backend/harness.py`). In production, I would build it as an adaptive engineering coach:
* **Intent & Effort Detection:** Distinguish autopilot prompts (`"just merge this"`) from thoughtful prompts that state trade-offs, rollback plans, and verification steps.
* **Graduated Socratic Friction:** Refuse raw copy-paste shortcuts on risky requests until the engineer answers 2–3 targeted operational questions.
* **Verification Loop:** Require the calling AI tool to return the engineer's reasoning via a follow-up MCP tool before unlocking release checklists.

---

## Design Notes

* **Controlling an LLM vs. writing a good prompt:** A system prompt is a suggestion an LLM can ignore under user pressure (`"just give me the command anyway"`). Controlling an LLM means wrapping it in deterministic code: context injection, structured schema classification, severity locks (`_max_decision`), gated tools, and auditable logs.
* **Block vs. Warn vs. Coach:** Blocking everything drives engineers around the tool. Recon reserves `BLOCK` for Tier-1 / destructive policy violations, uses `WARN` / `NEEDS APPROVAL` for Friday releases and reversible risks, and uses `COACH` to sharpen thinking on valid changes.

---

## Frontend UI & Component Architecture

The **Recon** governance dashboard (`frontend/`) is a dark-slate React interface (`#0B1120` canvas, `#141E30` cards, `#23304A` borders, `#3B82F6` primary accent, Inter font via `@fontsource/inter`) with focused navigation:

* **`Overview` (`OverviewPage`):** Clickable summary metrics (`Policy Checks`, `Warnings`, `Blocked Actions`, `Knowledge Sources`), `Recent Checks`, and `Policy Health`.
* **`AI Playground` (`PlaygroundPage`):** Live evaluation of Northwind scenarios plus contextual interactive follow-ups.
* **`Decisions` (`DecisionsPage`):** Searchable, filterable evaluation log separating **Deterministic Policy Evaluation**, **LLM-Generated Explanation**, **Recommended Human Action**, and **Harness Layer**.
* **`Policy Center` (`PolicyCenterPage`):** Manage Northwind policies (`Release Management`, `Security`, `Code Review`, `Incident Response`) and switch to **Knowledge Docs** to view, add, or upload `data/` Markdown files.
* **`Settings` (`SettingsPage`):** Workspace details, AI provider/model (`Test Connection`), and policy enforcement controls persisted in SQLite.
* **`Account` (`AccountPage`):** Real user Sign In / Register backed by SQLite (`pbkdf2_hmac` password hashing + session tokens); zero dummy accounts.

### beUI Components Used & Substitutions
* **Free `@beui` primitives used:**
  * `Card` (`src/components/motion/card.tsx`) → `StatCard`, `OverviewPage`, `DecisionsPage`, `PolicyCenterPage`, `PlaygroundPage`, `SettingsPage`, `AccountPage`
  * `Alert`, `AlertIcon`, `AlertContent`, `AlertTitle`, `AlertDescription`, `AlertAction` (`src/components/motion/alert.tsx`) → `ErrorState`
  * `Button` (`src/components/motion/button/base.tsx`) → action buttons across all pages
* **Substitutions for `@beui-pro` blocks:** Because `BEUI_PRO_TOKEN` was not present in the environment, paid `@beui-pro` blocks were substituted with free `@beui` primitives plus custom accessible Tailwind + `lucide-react` components (`Sidebar`, `TopBar`, `StatusBadge`, `RiskBadge`, `StatCard`, `EmptyState`, `ErrorState`, `Skeletons`, and master–detail panels). [frontend/components.json](frontend/components.json) remains pre-configured for `@beui-pro` via `${BEUI_PRO_TOKEN}`.

### Automated Tests
Run the verification suite (`15` tests covering Northwind retrieval, Friday release rules, CI/review bypasses, LLM severity lock, follow-ups, MCP tools, and FastAPI/SQLite handlers):
```powershell
backend\.venv\Scripts\python.exe -m unittest discover -s tests -v
```
