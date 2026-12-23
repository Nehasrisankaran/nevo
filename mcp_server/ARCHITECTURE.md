# WorkMate MCP Server & In-Site AI Assistant — Architecture & Workflow

This document explains everything built for the **Model Context Protocol (MCP)** integration in WorkMate: the standalone `workmate-mcp` server, the FastAPI + Gemini orchestrator, the React AI Assistant UI, and the exact end-to-end runtime workflow.

---

## 1. High-Level Architecture

The system is split into three decoupled layers that communicate over HTTP using the user's own JWT for end-to-end RBAC enforcement:

```mermaid
flowchart LR
    UI["React Frontend<br/>(/assistant & Ask AI widget)"] -->|"POST /api/v1/assistant/chat<br/>Authorization: Bearer &lt;user_jwt&gt;"| API["FastAPI Backend<br/>(/api/v1/assistant)"]
    API -->|"1. Discover & call tools<br/>Streamable HTTP + Bearer JWT"| MCP["WorkMate MCP Server<br/>(mcp_server :8100/mcp)"]
    API <-->|"2. Reasoning & function calls<br/>(gemini-3.5-flash-lite)"| GEMINI["Google Gemini API"]
    MCP -->|"3. Read-only GET requests<br/>Authorization: Bearer &lt;user_jwt&gt;"| CORE["WorkMate Core API<br/>(FastAPI /api/v1 :8000)"]
    CORE -->|"4. RequireAccess RBAC"| DB[("PostgreSQL<br/>fanam_hrms")]

    EXT["External MCP Clients<br/>(Antigravity, Claude, Cursor)"] -->|"stdio (workmate-mcp.exe)"| MCP
```

---

## 2. End-to-End Workflow (What Happens on Every Chat Message)

When a logged-in user types a question (e.g., *"Who is over capacity this month?"*) in the AI Assistant:

```mermaid
sequenceDiagram
    actor User
    participant FE as React UI (AssistantChat)
    participant BE as FastAPI (/api/v1/assistant/chat)
    participant MCP as workmate-mcp (:8100/mcp)
    participant Gem as Gemini API
    participant Core as WorkMate /api/v1 (:8000)

    User->>FE: Sends message
    FE->>FE: Saves message to assistantStore (localStorage, max 5 recent + pinned)
    FE->>BE: POST /api/v1/assistant/chat + Bearer JWT
    BE->>BE: Validates JWT via get_current_active_user
    BE->>MCP: initialize + notifications/initialized (Bearer JWT)
    MCP-->>BE: mcp-session-id
    BE->>MCP: tools/list
    MCP-->>BE: 32 read-only MCP tool schemas
    BE->>BE: _sanitize_schema() -> Gemini functionDeclarations

    loop Up to MAX_TOOL_ROUNDS (6)
        BE->>Gem: generateContent (systemInstruction + history + tools)
        alt Gemini requests functionCall(s)
            Gem-->>BE: functionCall (e.g. get_resource_utilization)
            BE->>MCP: tools/call (Bearer JWT + mcp-session-id)
            Note over MCP: BearerForwardMiddleware sets<br/>request_bearer_token ContextVar
            MCP->>Core: GET /api/v1/pm/utilization?timeframe=this_month<br/>Authorization: Bearer &lt;user_jwt&gt;
            Core-->>MCP: Scoped JSON response
            MCP-->>BE: Tool result
            BE->>BE: Appends functionResponse to contents
        else Gemini returns final text
            Gem-->>BE: Markdown answer
        end
    end

    BE-->>FE: { reply, tools_used }
    FE->>FE: Updates assistantStore & renders Markdown + tool badges
```

### Step-by-Step Breakdown

1. **User Input & Persistence (`frontend/src/components/assistant/AssistantChat.tsx`, `frontend/src/stores/assistantStore.ts`)**:
   - The user submits a prompt from either the floating **Ask AI** widget or the `/assistant` page.
   - `useAssistantStore` immediately appends the user message to `localStorage` (`workmate-assistant-history`), keeping pinned chats at the top and up to **5** unpinned recent conversations.
2. **Authenticated Backend Request (`backend/app/api/v1/routes/assistant.py`)**:
   - Axios (`frontend/src/services/api.ts`) attaches the user's `access_token` and sends `POST /api/v1/assistant/chat`.
   - FastAPI validates the user with `get_current_active_user` and passes the raw Bearer token to `run_mcp_assistant_chat()`.
3. **MCP Session Handshake (`backend/app/services/mcp_assistant.py`)**:
   - `_McpHttpSession` opens a Streamable HTTP JSON-RPC session with `WORKMATE_MCP_URL` (`http://127.0.0.1:8100/mcp`), sending `Authorization: Bearer <user_jwt>` and `Accept: application/json, text/event-stream`.
   - It sends `initialize` → captures `mcp-session-id` → sends `notifications/initialized` → calls `tools/list`.
   - `_sanitize_schema()` strips JSON Schema keys (`$schema`, `additionalProperties`, `title`, `default`, and nullable `anyOf` wrappers) so Gemini's `functionDeclarations` accepts every tool schema cleanly.
4. **Gemini Tool-Calling Loop (`MAX_TOOL_ROUNDS = 6`)**:
   - `mcp_assistant.py` calls `generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent` (default `gemini-3.5-flash-lite`) with `SYSTEM_PROMPT`, the conversation history, and all MCP tool declarations.
   - If Gemini returns `functionCall` parts, the backend executes each one on the MCP session (`tools/call`), extracts JSON/text via `_extract_tool_output()`, and feeds `functionResponse` parts back to Gemini.
   - Once Gemini returns a final text response, the backend returns `{ reply, tools_used }`.
5. **Per-User RBAC Forwarding in MCP (`mcp_server/src/workmate_mcp/server.py`, `mcp_server/src/workmate_mcp/client.py`)**:
   - On every incoming HTTP request to `:8100/mcp`, `BearerForwardMiddleware` reads `Authorization: Bearer <token>` and stores it in `request_bearer_token` (`ContextVar`).
   - `WorkMateClient.get()` uses `request_bearer_token.get()` when present (falling back to static credentials only in `stdio` mode), and `get_org_id()` caches `organization_id` per token via `/auth/me`.
   - Consequently, `/api/v1` enforces the exact `RequireAccess` policies (`backend/app/core/deps.py`) and role filters for that specific logged-in user.

---

## 3. MCP Server (`mcp_server/`) Reference

Built with the Python `mcp` SDK (`MCPServer` v2.3.0) in `mcp_server/`.

### Transports
- **`stdio`** (default): Used by external AI clients (Antigravity, Claude Desktop, Cursor) via `workmate-mcp.exe`. Authenticates using `WORKMATE_EMAIL`/`WORKMATE_PASSWORD` (with automatic `401` refresh via `/auth/refresh`) or `WORKMATE_ACCESS_TOKEN`.
- **`streamable-http`**: Used by the WorkMate backend via `workmate-mcp --transport streamable-http --host 127.0.0.1 --port 8100`. Wraps `MCPServer.streamable_http_app()` with `BearerForwardMiddleware`.

### 32 Read-Only Tools (`readOnlyHint=True, idempotentHint=True`)

| Module | Tools | Backend Endpoints |
| :--- | :--- | :--- |
| **PM & Analytics** (`tools/pm.py`) | `get_pm_summary`, `get_resource_utilization`, `get_delivery_analytics`, `get_pending_tasks_today`, `list_pm_tasks`, `list_pm_milestones`, `get_employee_evaluations` | `/pm/summary`, `/pm/utilization`, `/pm/delivery-analytics`, `/pm/tasks/pending`, `/pm/tasks`, `/pm/milestones`, `/pm/employee-evaluations` |
| **Projects & Tasks** (`tools/projects.py`) | `list_projects`, `get_project_details`, `get_project_tasks`, `get_project_schedule_health`, `get_task_details`, `get_task_subtasks_and_deps`, `get_task_comments_and_activity`, `get_my_tasks` | `/organizations/{org_id}/projects`, `/projects/{id}`, `/projects/{id}/tasks`, `/projects/{id}/schedule-health`, `/tasks/{id}`, `/tasks/{id}/subtasks`, `/tasks/{id}/dependencies`, `/tasks/{id}/comments`, `/tasks/{id}/activity`, `/organizations/{org_id}/my-tasks` |
| **HR, Leave & Attendance** (`tools/hr.py`) | `list_employees`, `get_employee_profile`, `get_employee_tasks`, `get_employee_direct_reports`, `list_leave_requests`, `get_leave_balances`, `list_holidays`, `get_attendance_records` | `/employees`, `/employees/{id}`, `/employees/{id}/tasks`, `/employees/{id}/direct-reports`, `/leave/requests/{scope}`, `/leave/balances`, `/holidays`, `/attendance` |
| **Performance & Goals** (`tools/performance.py`) | `get_my_performance`, `get_employee_performance`, `get_organization_performance`, `list_goals`, `get_goal_details`, `list_review_cycles`, `get_cycle_reports`, `get_review_details`, `get_manager_attention_signals` | `/performance/me`, `/performance/employees/{id}`, `/performance/organization`, `/performance/goals`, `/performance/goals/{id}`, `/performance/goals/{id}/alignments`, `/performance/review-cycles`, `/performance/review-cycles/{id}/reports`, `/performance/reviews/{id}`, `/performance/signals/manager` |

### Resources & Prompts (`server.py`)
- **Resources**: `workmate://pm/summary`, `workmate://pm/utilization/this_month`
- **Prompts**: `weekly_delivery_risk_briefing`, `project_health_check(project_id)`

---

## 4. Frontend AI Assistant UI (`frontend/`)

- **`frontend/src/pages/assistant/AssistantPage.tsx`** (`/assistant` route in `App.tsx`):
  - Full-bleed layout with a collapsible left history sidebar (**Pinned** section + **Recent Chats** capped at 5, **New Chat**, and delete).
  - Compact top bar with an **Info (`i`)** button that lazily fetches `GET /api/v1/assistant/tools` and displays the available MCP tools in a popover.
- **`frontend/src/components/assistant/AssistantChat.tsx`**:
  - Shared chat component used by both `/assistant` and the floating widget, featuring starter prompts, Markdown + GFM rendering (`react-markdown`, `remark-gfm`), and `tools_used` badges under assistant replies.
- **`frontend/src/components/assistant/FloatingAssistantWidget.tsx`**:
  - Rendered inside `frontend/src/layouts/AppShell.tsx` across all protected pages (auto-hidden when already on `/assistant`).
- **`frontend/src/services/assistantService.ts`**:
  - Typed Axios wrappers for `/assistant/chat` and `/assistant/tools`.

---

## 5. Configuration, Running & Verification

### Key Environment Variables (`backend/app/core/config.py`)
- `GEMINI_API_KEY`: Required in `backend/.env` for the in-site assistant.
- `GEMINI_MODEL`: Defaults to `gemini-3.5-flash-lite`.
- `WORKMATE_MCP_URL`: Defaults to `http://127.0.0.1:8100/mcp`.

### Running Locally
1. **Backend (`:8000`)**: `.\run_backend.ps1`
2. **MCP Server (`:8100`)**: `.\mcp_server\.venv\Scripts\workmate-mcp.exe --transport streamable-http --host 127.0.0.1 --port 8100`
3. **Frontend (`:5173`)**: `.\run_frontend.ps1`

### Test & Build Coverage
- **MCP Server**: `mcp_server\.venv\Scripts\pytest.exe mcp_server\tests -v` (`mcp_server/tests/test_tools.py`) — tests JWT login/refresh, `401` retry, per-request `request_bearer_token` isolation, and tool/resource/prompt registration.
- **Backend Assistant**: `.\venv\Scripts\python.exe -m pytest tests\test_assistant.py -v` (`backend/tests/test_assistant.py`) — tests Gemini schema sanitization, SSE/JSON MCP response parsing, and tool output extraction.
- **Frontend**: `npm run build` (`tsc -b && vite build`) — verifies TypeScript types and production bundle.
