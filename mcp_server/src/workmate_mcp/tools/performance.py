from __future__ import annotations

import asyncio
from typing import Any, Callable

from mcp.server.mcpserver import MCPServer
from mcp.types import ToolAnnotations

from workmate_mcp.client import WorkMateClient

READ_ONLY = ToolAnnotations(readOnlyHint=True, idempotentHint=True)


def register_performance_tools(mcp: MCPServer, get_client: Callable[[], WorkMateClient]) -> None:
    """Register read-only Performance, Goals, Review Cycles, and Signals tools."""

    @mcp.tool(annotations=READ_ONLY)
    async def get_my_performance() -> Any:
        """Get the authenticated user's performance dashboard context."""
        return await get_client().get("/performance/me")

    @mcp.tool(annotations=READ_ONLY)
    async def get_employee_performance(employee_id: int) -> Any:
        """Get performance report context for a specific employee."""
        return await get_client().get(f"/performance/employees/{employee_id}")

    @mcp.tool(annotations=READ_ONLY)
    async def get_organization_performance() -> Any:
        """Get organization-wide performance summary and metrics."""
        return await get_client().get("/performance/organization")

    @mcp.tool(annotations=READ_ONLY)
    async def list_goals(
        level: str | None = None,
        owner_id: int | None = None,
        department_id: int | None = None,
        status: str | None = None,
    ) -> Any:
        """List performance goals with optional level, owner_id, department_id, or status filters."""
        return await get_client().get(
            "/performance/goals",
            params={
                "level": level,
                "owner_id": owner_id,
                "department_id": department_id,
                "status": status,
            },
        )

    @mcp.tool(annotations=READ_ONLY)
    async def get_goal_details(goal_id: int) -> dict[str, Any]:
        """Get a goal's details along with its goal alignments."""
        client = get_client()
        goal, alignments = await asyncio.gather(
            client.get(f"/performance/goals/{goal_id}"),
            client.get(f"/performance/goals/{goal_id}/alignments"),
        )
        return {"goal": goal, "alignments": alignments}

    @mcp.tool(annotations=READ_ONLY)
    async def list_review_cycles() -> Any:
        """List performance review cycles in the organization."""
        return await get_client().get("/performance/review-cycles")

    @mcp.tool(annotations=READ_ONLY)
    async def get_cycle_reports(cycle_id: int) -> Any:
        """List performance reports within a specific review cycle."""
        return await get_client().get(f"/performance/review-cycles/{cycle_id}/reports")

    @mcp.tool(annotations=READ_ONLY)
    async def get_review_details(review_id: int) -> Any:
        """Get full details for a performance review by review ID."""
        return await get_client().get(f"/performance/reviews/{review_id}")

    @mcp.tool(annotations=READ_ONLY)
    async def get_manager_attention_signals() -> Any:
        """Get proactive manager attention signals for performance coaching and follow-up."""
        return await get_client().get("/performance/signals/manager")
