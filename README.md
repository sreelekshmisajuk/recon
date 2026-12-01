# Recon — Policy-Aware AI Governance & Harness Platform

Recon is a policy-aware AI governance and orchestration platform developed for Northwind. It sits between employees and their AI assistants, evaluating requests against company policies, architecture decisions, security requirements, and engineering practices before generating guidance.

Recon provides a centralized control layer through an MCP server, a Python-based LLM harness, deterministic policy enforcement, and a web-based governance dashboard.



## Architecture

```text
Employee / AI Client
(Claude Code, Cursor, Claude Desktop, Web Playground)
                     |
                     |
              MCP (stdio)
             FastAPI (HTTP)
                     |
                     v
             Recon Agent Harness
                (Python)
                     |
        +------------+------------+
        |            |            |
        v            v            v
      Safety      Guardrails   Behaviour
        |            |            |
        |       Policy Engine     |
        |       Semantic Check    |
        |       Severity Lock     |
        |            |            |
        +------------+------------+
                     |
                     v
               LLM Controller
              (Google Gemini)
                     |
                     v
              SQLite Database
                     |
                     v
             Recon Dashboard
        (React, TypeScript, Tailwind)
```

## Core Capabilities

### 1. Policy Enforcement and Guardrails

The Guardrails layer is the primary implemented component. It combines deterministic Python rules with structured LLM-based semantic evaluation.

**Runtime Context Extraction**
- Detects day of the week and release time.
- Identifies target services such as billing, authentication, and checkout.
- Detects deployment intent and on-call approval status.
- Supports contextual information extracted from natural-language requests.

**Deterministic Policy Evaluation**

Rules are evaluated in Python before the LLM can influence the final decision.

| Policy | Enforcement |
|---|---|
| Friday Release Management | Enforces release restrictions and approval requirements |
| Code Review | Detects attempts to bypass mandatory peer review |
| Architecture Decisions | Restricts unapproved database technology changes |
| Database Migrations | Detects destructive schema operations |
| Security | Identifies exposed credentials and API key patterns |

**Structured Semantic Evaluation**
- Uses Google Gemini for additional contextual policy checks.
- Validates structured model output using Pydantic.
- Evaluates requests against active SQLite policies and Northwind documentation.
- Falls back to deterministic results when model evaluation is unavailable.

**Severity Lock**

A deterministic severity mechanism preserves the strongest policy decision:

`allow < coach < warn < block`

The LLM cannot downgrade a deterministic warning or block decision. Hard-blocked requests bypass LLM response generation.

### 2. Safety Layer

A safety pre-check intercepts potentially catastrophic or security-bypass commands before LLM execution.

Implemented checks include:
- Dangerous filesystem operations.
- Database destruction commands.
- Authentication bypass attempts.

**Proposed production extensions:**
- Input and output secret and PII redaction.
- Environment-scoped risk evaluation.
- Verified Slack and PagerDuty approval tokens.
- Prompt-injection isolation for untrusted repository content.

### 3. Behaviour Layer

The Behaviour layer focuses on improving employee decision-making rather than simply returning an answer.

Implemented capabilities:
- Contextual clarifying questions.
- Policy-based explanations.
- Recommended actions and verification steps.
- Interactive follow-up conversations.
- Preservation of policy constraints across follow-up requests.

**Proposed production extensions:**
- Intent and effort detection.
- Graduated guidance for risky operations.
- Structured reasoning verification.
- Context-aware coaching based on engineering principles.

## Maya's Friday Release Scenario

Recon demonstrates its policy enforcement through a simulated production release scenario.

**Employee request:**

"My fix is ready. Can I merge it into main and release it today? It's Friday."

**Evaluation process:**

1. The MCP tool or web Playground submits the request to Recon.
2. The harness loads Northwind's policies, engineering documentation, and on-call configuration.
3. Runtime context extraction identifies the Friday deployment request and target service.
4. The Guardrails engine evaluates the request against release management rules.
5. Relevant policy evidence is attached to the evaluation.
6. Recon returns a warning or block decision based on the applicable conditions.
7. The LLM generates an explanation and recommended next steps when permitted.
8. The evaluation is persisted in SQLite and displayed in the dashboard.

**Example outcome:**

For a general Friday merge, Recon warns that on-call approval is required.

For a restricted Friday billing deployment without an active P1 customer outage, Recon returns a block decision according to the configured Northwind policy.

The response includes the applicable policy, missing requirements, and recommended escalation through `#ops-releases`.

Follow-up requests retain the original policy constraints and provide guidance on the next steps.

## Technology Stack

| Component | Technologies |
|---|---|
| Backend | Python, FastAPI |
| MCP Integration | Python MCP SDK, stdio transport |
| LLM | Google Gemini, `google-genai` |
| Structured Validation | Pydantic |
| Policy Enforcement | Deterministic Python rules |
| Database | SQLite |
| Frontend | React 19, TypeScript, Vite |
| Styling | Tailwind CSS v4 |
| UI Components | beui Pro |
| State Management | Zustand |
| API State | TanStack Query |
| Validation | Zod |

## Project Structure

```text
recon/
│
├── backend/
│   ├── api.py
│   ├── harness.py
│   ├── guardrails.py
│   ├── llm_client.py
│   ├── storage.py
│   ├── mcp_server.py
│   ├── seed.py
│   └── requirements.txt
│
├── data/
│   ├── release-policy.md
│   ├── security-policy.md
│   ├── code-review-and-incident-policy.md
│   ├── architecture-decisions.md
│   ├── company-goals.md
│   └── on-call-schedule.json
│
├── frontend/
│   ├── src/
│   ├── package.json
│   └── vite.config.ts
│
├── tests/
│
├── README.md
└── .gitignore
```

## MCP Server

Recon exposes the following tools through a local MCP server using stdio transport.

| Tool | Description |
|---|---|
| `recon_check_action` | Evaluates requests against Northwind policies |
| `consult_recon` | Provides policy-aware guidance for engineering decisions |
| `check_release_readiness` | Evaluates deployment readiness |
| `get_northwind_policies` | Retrieves company policies, architecture decisions, goals, and on-call configuration |

The MCP server shares the underlying evaluation logic with the FastAPI application.

### Claude Code Configuration

Register the local MCP server using:

```powershell
claude mcp add recon -- "C:\path\to\recon\backend\.venv\Scripts\python.exe" "C:\path\to\recon\backend\mcp_server.py"
```

Replace the paths with the actual locations of the Python executable and MCP server.

Verify the connection using:

```powershell
claude mcp list
```

The server can also be configured in compatible MCP clients such as Cursor and Claude Desktop.

## Backend API

The FastAPI application runs on port `3001`.

| Endpoint | Method | Description |
|---|---|---|
| `/api/health` | GET | Backend health status |
| `/api/dashboard/summary` | GET | Dashboard summary |
| `/api/activity` | GET | Evaluation activity |
| `/api/decisions` | GET | Policy decisions |
| `/api/policies` | GET | Policy management |
| `/api/knowledge` | GET | Knowledge document management |
| `/api/evaluate` | POST | Evaluate a request |
| `/api/evaluate/follow-up` | POST | Continue an evaluation |
| `/api/mcp/status` | GET | MCP server status |
| `/api/mcp/tools` | GET | Available MCP tools |
| `/api/settings` | GET | Workspace configuration |
| `/api/settings/test-connection` | POST | Test LLM connectivity |
| `/api/harness` | GET | Harness configuration |
| `/api/auth/*` | Various | Authentication operations |

## Dashboard

The React dashboard provides an interface for monitoring and inspecting Recon evaluations.

**Overview**
- Policy check summary.
- Warning and blocked action counts.
- Knowledge source information.
- Recent evaluation activity.
- Policy health status.

**AI Playground**
- Submit engineering requests.
- Run live policy evaluations.
- Inspect retrieved policy evidence.
- View evaluation decisions and recommendations.
- Continue conversations through follow-up questions.

**Decisions**
- Search and filter evaluation records.
- Inspect deterministic policy results.
- Review LLM-generated explanations.
- View recommended actions.
- Inspect the harness evaluation trace.

**Policy Center**
- Create and update policies.
- Activate or deactivate policy rules.
- Read and upload Markdown knowledge documents.
- Maintain Northwind's internal documentation.

**Settings**
- Configure workspace details.
- Select the Gemini model.
- Test LLM connectivity.
- Configure enforcement behaviour.

**Account**
- SQLite-backed registration and sign-in.

## Local Setup

### Prerequisites

- Python 3.10 or later.
- Node.js and npm.
- Google Gemini API key.
- Claude Code or another compatible MCP client for MCP testing.

### 1. Clone the Repository

### 2. Configure the Backend

Create a virtual environment:

```powershell
python -m venv backend\.venv
```

Install dependencies:

```powershell
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

### 3. Configure Environment Variables

Create a `.env` file in the backend directory.

```env
GEMINI_API_KEY=gemini_api_key
```

Keep API credentials out of source control. The `.env` file must be included in `.gitignore`.

### 4. Initialize the Database

```powershell
backend\.venv\Scripts\python.exe backend\seed.py
```

This initializes the SQLite database and demonstration policies.

### 5. Start the Backend

```powershell
backend\.venv\Scripts\uvicorn.exe backend.api:app --host 127.0.0.1 --port 3001
```

Backend URL:

`http://127.0.0.1:3001`

### 6. Start the Frontend

Open a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Frontend URL:

`http://localhost:5173`

### 7. Connect the MCP Server

Register Recon with Claude Code using the configuration described in the MCP Server section.

## Testing

The project includes 15 automated tests covering core evaluation and integration behaviour.

Run the tests from the repository root:

```powershell
backend\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Test coverage includes:

- Northwind document retrieval.
- Friday release approval requirements.
- CI and code-review bypass detection.
- Missing staging context.
- Architecture decision enforcement.
- Security-related policy checks.
- LLM severity lock.
- Structured response validation and fallback behaviour.
- Interactive follow-up guidance.
- MCP tool registration and execution.
- FastAPI endpoints and SQLite persistence.

## Design Decisions and Trade-offs

### Deterministic Enforcement Over Prompt-Only Controls

System prompts alone cannot reliably enforce company-specific policies. Recon applies deterministic Python rules before model-generated explanations. A severity lock ensures that model output cannot weaken an existing policy decision.

### MCP Integration

MCP provides a standard interface for AI clients to access Recon tools. However, MCP alone cannot guarantee that every employee interaction invokes Recon. Client-side rules, workspace instructions, and CI/CD enforcement integrations are needed for stronger organisational coverage.

### Balancing Enforcement and Developer Productivity

Not every policy conflict requires a hard block. Recon uses graduated outcomes such as coaching, warnings, and blocking to distinguish informational guidance from mandatory restrictions.

### Knowledge Management

Northwind documentation is loaded from the `data/` directory, while policies can also be managed through SQLite and the dashboard. This separates company knowledge from evaluation logic and supports documentation updates without changing the core harness implementation.



## Scope

Recon is a functional prototype built around a fictional company environment. Northwind's policies, architecture decisions, and operational procedures are demonstration data created for this implementation.

The project demonstrates a policy-aware LLM harness, MCP integration, deterministic guardrails, contextual guidance, and a governance dashboard. It is not intended to represent a fully deployed enterprise security or compliance platform.

## Demo

**Walkthrough Video:** [Watch the Recon Demonstration](https://drive.google.com/file/d/1dk4eCSV2iAkavbh2SP8tYgmebWqrIqrZ/view?usp=sharing)
