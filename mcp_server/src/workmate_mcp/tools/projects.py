from __future__ import annotations

import asyncio
from typing import Any, Callable

from mcp.server.mcpserver import MCPServer
from mcp.types import ToolAnnotations

from workmate_mcp.client import WorkMateClient

READ_ONLY = ToolAnnotations(readOnlyHint=True, idempotentHint=True)


def register_project_tools(mcp: MCPServer, get_client: Callable[[], WorkMateClient]) -> None:
    """Register read-only Project and Task tools."""

    @mcp.tool(annotations=READ_ONLY)
    async def list_projects() -> Any:
        """List all projects in the authenticated user's organization."""
        client = get_client()
        org_id = await client.get_org_id()
        return await client.get(f"/organizations/{org_id}/projects")

    @mcp.tool(annotations=READ_ONLY)
    async def get_project_details(project_id: int) -> Any:
        """Get detailed metadata, status, and work mode for a project by ID."""
        return await get_client().get(f"/projects/{project_id}")

    @mcp.tool(annotations=READ_ONLY)
    async def get_project_tasks(project_id: int) -> Any:
        """List all tasks belonging to a specific project."""
        return await get_client().get(f"/projects/{project_id}/tasks")

    @mcp.tool(annotations=READ_ONLY)
    async def get_project_schedule_health(project_id: int) -> Any:
        """Get schedule health and timeline risk indicators for a project."""
        return await get_client().get(f"/projects/{project_id}/schedule-health")

    @mcp.tool(annotations=READ_ONLY)
    async def get_task_details(task_id: int) -> Any:
        """Get full details for a single task (status, priority, dates, estimated hours, assignees)."""
        return await get_client().get(f"/tasks/{task_id}")

    @mcp.tool(annotations=READ_ONLY)
    async def get_task_subtasks_and_deps(task_id: int) -> dict[str, Any]:
        """Get subtasks and dependencies for a task."""
        client = get_client()
        subtasks, dependencies = await asyncio.gather(
            client.get(f"/tasks/{task_id}/subtasks"),
            client.get(f"/tasks/{task_id}/dependencies"),
        )
        return {"task_id": task_id, "subtasks": subtasks, "dependencies": dependencies}

    @mcp.tool(annotations=READ_ONLY)
    async def get_task_comments_and_activity(task_id: int) -> dict[str, Any]:
        """Get comments and activity history for a task."""
        client = get_client()
        comments, activity = await asyncio.gather(
            client.get(f"/tasks/{task_id}/comments"),
            client.get(f"/tasks/{task_id}/activity"),
        )
        return {"task_id": task_id, "comments": comments, "activity": activity}

    @mcp.tool(annotations=READ_ONLY)
    async def get_my_tasks() -> Any:
        """List tasks assigned to the currently authenticated WorkMate user."""
        client = get_client()
        org_id = await client.get_org_id()
        return await client.get(f"/organizations/{org_id}/my-tasks")
