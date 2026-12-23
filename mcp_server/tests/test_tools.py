from __future__ import annotations

import json
import httpx
import pytest

from workmate_mcp.client import WorkMateAPIError, WorkMateClient, request_bearer_token
from workmate_mcp.config import Settings
from workmate_mcp.server import create_server


def _make_settings(**overrides) -> Settings:
    defaults = {
        "workmate_api_url": "http://testserver/api/v1",
        "workmate_email": "pm@fanamdigital.com",
        "workmate_password": "secret",
    }
    defaults.update(overrides)
    return Settings(**defaults)


@pytest.mark.asyncio
async def test_client_login_and_refresh_on_401():
    calls: list[tuple[str, str]] = []
    state = {"expired": True}

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append((request.method, request.url.path))
        if request.url.path == "/api/v1/auth/login":
            return httpx.Response(200, json={"access_token": "tok-1", "refresh_token": "ref-1"})
        if request.url.path == "/api/v1/auth/refresh":
            state["expired"] = False
            return httpx.Response(200, json={"access_token": "tok-2", "refresh_token": "ref-2"})
        if request.url.path == "/api/v1/pm/summary":
            auth = request.headers.get("Authorization")
            if auth == "Bearer tok-1" and state["expired"]:
                return httpx.Response(401, json={"detail": "Token expired"})
            assert auth == "Bearer tok-2"
            return httpx.Response(200, json={"overall_utilization": 82.5})
        return httpx.Response(404, json={"detail": "Not found"})

    client = WorkMateClient(_make_settings(), transport=httpx.MockTransport(handler))
    try:
        res = await client.get("/pm/summary", params={"timeframe": "this_month"})
        assert res == {"overall_utilization": 82.5}
        assert calls == [
            ("POST", "/api/v1/auth/login"),
            ("GET", "/api/v1/pm/summary"),
            ("POST", "/api/v1/auth/refresh"),
            ("GET", "/api/v1/pm/summary"),
        ]
    finally:
        await client.aclose()


@pytest.mark.asyncio
async def test_client_raises_on_missing_credentials():
    client = WorkMateClient(
        Settings(workmate_api_url="http://testserver/api/v1"),
        transport=httpx.MockTransport(lambda req: httpx.Response(500)),
    )
    try:
        with pytest.raises(WorkMateAPIError) as exc_info:
            await client.get("/pm/summary")
        assert exc_info.value.status_code == 401
    finally:
        await client.aclose()


@pytest.mark.asyncio
async def test_server_tools_and_resources():
    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == "/api/v1/auth/me":
            return httpx.Response(200, json={"id": 1, "organization_id": 42})
        if path == "/api/v1/pm/utilization":
            return httpx.Response(
                200,
                json={
                    "team": {"overall_utilization_percentage": 78.0},
                    "per_employee": [{"id": 7, "resource": "Asha", "utilization_percentage": 85.0}],
                },
            )
        if path == "/api/v1/organizations/42/projects":
            return httpx.Response(200, json=[{"id": 10, "name": "WorkMate Core"}])
        if path == "/api/v1/tasks/99/subtasks":
            return httpx.Response(200, json=[{"id": 100, "title": "Subtask A"}])
        if path == "/api/v1/tasks/99/dependencies":
            return httpx.Response(200, json=[{"id": 1, "depends_on_task_id": 98}])
        if path == "/api/v1/pm/summary":
            return httpx.Response(200, json={"total_tasks": 12})
        if path == "/api/v1/leave/requests/pending":
            return httpx.Response(200, json=[{"id": 5, "status": "Pending"}])
        if path == "/api/v1/attendance":
            return httpx.Response(200, json={"items": [{"id": 1, "date": "2026-12-03"}]})
        if path == "/api/v1/performance/goals/12":
            return httpx.Response(200, json={"id": 12, "title": "Ship MCP"})
        if path == "/api/v1/performance/goals/12/alignments":
            return httpx.Response(200, json=[{"id": 1, "parent_goal_id": 10}])
        return httpx.Response(404, json={"detail": f"Unexpected path {path}"})

    client = WorkMateClient(
        _make_settings(workmate_access_token="static-tok"),
        transport=httpx.MockTransport(handler),
    )
    server = create_server(_make_settings(), client=client)

    try:
        tools = await server.list_tools()
        tool_names = {t.name for t in tools}
        assert {
            "get_pm_summary",
            "get_resource_utilization",
            "get_delivery_analytics",
            "get_pending_tasks_today",
            "list_pm_tasks",
            "list_pm_milestones",
            "get_employee_evaluations",
            "list_projects",
            "get_project_details",
            "get_project_tasks",
            "get_project_schedule_health",
            "get_task_details",
            "get_task_subtasks_and_deps",
            "get_task_comments_and_activity",
            "get_my_tasks",
            "list_employees",
            "get_employee_profile",
            "get_employee_tasks",
            "get_employee_direct_reports",
            "list_leave_requests",
            "get_leave_balances",
            "list_holidays",
            "get_attendance_records",
            "get_my_performance",
            "get_employee_performance",
            "get_organization_performance",
            "list_goals",
            "get_goal_details",
            "list_review_cycles",
            "get_cycle_reports",
            "get_review_details",
            "get_manager_attention_signals",
        }.issubset(tool_names)

        # Call get_resource_utilization
        util_res = await server.call_tool("get_resource_utilization", {"timeframe": "this_month"})
        assert util_res.structured_content["team"]["overall_utilization_percentage"] == 78.0

        # Call list_projects (verifies /auth/me -> org_id=42 resolution)
        projects_res = await server.call_tool("list_projects", {})
        assert [json.loads(c.text) for c in projects_res.content] == [{"id": 10, "name": "WorkMate Core"}]

        # Call combined subtasks + dependencies tool
        deps_res = await server.call_tool("get_task_subtasks_and_deps", {"task_id": 99})
        assert deps_res.structured_content["task_id"] == 99
        assert len(deps_res.structured_content["subtasks"]) == 1
        assert len(deps_res.structured_content["dependencies"]) == 1

        # Call HR & Performance tools
        leave_res = await server.call_tool("list_leave_requests", {"scope": "pending"})
        assert [json.loads(c.text) for c in leave_res.content] == [{"id": 5, "status": "Pending"}]

        att_res = await server.call_tool("get_attendance_records", {"scope": "all", "date": "2026-12-03"})
        assert json.loads(att_res.content[0].text)["items"][0]["date"] == "2026-12-03"

        goal_res = await server.call_tool("get_goal_details", {"goal_id": 12})
        assert goal_res.structured_content["goal"]["title"] == "Ship MCP"
        assert len(goal_res.structured_content["alignments"]) == 1

        # Verify resources and prompts are registered
        resources = await server.list_resources()
        assert {str(r.uri) for r in resources} == {
            "workmate://pm/summary",
            "workmate://pm/utilization/this_month",
        }
        prompts = await server.list_prompts()
        assert {p.name for p in prompts} == {"weekly_delivery_risk_briefing", "project_health_check"}
    finally:
        await client.aclose()


@pytest.mark.asyncio
async def test_client_per_request_bearer_token_override():
    seen_headers: list[str | None] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_headers.append(request.headers.get("Authorization"))
        if request.url.path == "/api/v1/auth/me":
            token = request.headers.get("Authorization")
            org_id = 101 if token == "Bearer user-a-jwt" else 202
            return httpx.Response(200, json={"id": 1, "organization_id": org_id})
        return httpx.Response(200, json={"ok": True})

    client = WorkMateClient(
        _make_settings(workmate_access_token="default-tok"),
        transport=httpx.MockTransport(handler),
    )
    try:
        ctx_a = request_bearer_token.set("user-a-jwt")
        try:
            assert await client.get_org_id() == 101
        finally:
            request_bearer_token.reset(ctx_a)

        ctx_b = request_bearer_token.set("user-b-jwt")
        try:
            assert await client.get_org_id() == 202
        finally:
            request_bearer_token.reset(ctx_b)

        assert seen_headers == ["Bearer user-a-jwt", "Bearer user-b-jwt"]
    finally:
        await client.aclose()
