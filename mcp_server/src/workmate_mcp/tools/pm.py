from __future__ import annotations

from typing import Any, Callable, Literal

from mcp.server.mcpserver import MCPServer
from mcp.types import ToolAnnotations

from workmate_mcp.client import WorkMateClient

READ_ONLY = ToolAnnotations(readOnlyHint=True, idempotentHint=True)


def register_pm_tools(mcp: MCPServer, get_client: Callable[[], WorkMateClient]) -> None:
    """Register read-only Project Manager & Analytics tools."""

    @mcp.tool(annotations=READ_ONLY)
    async def get_pm_summary(
        timeframe: Literal["today", "this_week", "this_month", "last_30_days", "all"] = "this_month",
    ) -> dict[str, Any]:
        """Get the executive PM summary (task counts, completion rate, overall utilization, and risks)."""
        return await get_client().get("/pm/summary", params={"timeframe": timeframe})

    @mcp.tool(annotations=READ_ONLY)
    async def get_resource_utilization(
        timeframe: Literal["today", "this_week", "this_month", "custom"] = "this_month",
        custom_start: str | None = None,
        custom_end: str | None = None,
    ) -> dict[str, Any]:
        """Get per-employee and team resource utilization metrics.

        For custom ranges, pass timeframe='custom' with YYYY-MM-DD dates in custom_start and custom_end.
        """
        params: dict[str, Any] = {"timeframe": timeframe}
        if timeframe == "custom":
            params["custom_start"] = custom_start
            params["custom_end"] = custom_end
        return await get_client().get("/pm/utilization", params=params)

    @mcp.tool(annotations=READ_ONLY)
    async def get_delivery_analytics(
        timeframe: Literal["today", "this_week", "this_month", "all"] = "this_month",
    ) -> dict[str, Any]:
        """Get delivery risk analytics, overdue/blocked tasks, and ETA health metrics."""
        return await get_client().get("/pm/delivery-analytics", params={"timeframe": timeframe})

    @mcp.tool(annotations=READ_ONLY)
    async def get_pending_tasks_today() -> Any:
        """List tasks that are pending or due today across the organization."""
        return await get_client().get("/pm/tasks/pending")

    @mcp.tool(annotations=READ_ONLY)
    async def list_pm_tasks(
        status: str | None = None,
        priority: str | None = None,
        project_id: int | None = None,
        assignee_id: int | None = None,
    ) -> Any:
        """List tasks from the PM hub with optional status, priority, project_id, or assignee_id filters."""
        return await get_client().get(
            "/pm/tasks",
            params={
                "status": status,
                "priority": priority,
                "project_id": project_id,
                "assignee_id": assignee_id,
            },
        )

    @mcp.tool(annotations=READ_ONLY)
    async def list_pm_milestones(project_id: int | None = None) -> Any:
        """List project milestones and their completion status."""
        return await get_client().get("/pm/milestones", params={"project_id": project_id})

    @mcp.tool(annotations=READ_ONLY)
    async def get_employee_evaluations() -> Any:
        """Get PM evaluation metrics and task performance summaries per employee."""
        return await get_client().get("/pm/employee-evaluations")
