from __future__ import annotations

import argparse
from contextlib import asynccontextmanager
import json
from typing import AsyncIterator

from mcp.server.mcpserver import MCPServer

from workmate_mcp.client import WorkMateClient, request_bearer_token
from workmate_mcp.config import Settings, get_settings
from workmate_mcp.tools.hr import register_hr_tools
from workmate_mcp.tools.performance import register_performance_tools
from workmate_mcp.tools.pm import register_pm_tools
from workmate_mcp.tools.projects import register_project_tools


def create_server(
    settings: Settings | None = None,
    client: WorkMateClient | None = None,
) -> MCPServer:
    """Build and configure the WorkMate MCP server."""
    cfg = settings or get_settings()
    shared_client = client or WorkMateClient(cfg)

    @asynccontextmanager
    async def lifespan(_app: MCPServer) -> AsyncIterator[None]:
        try:
            yield
        finally:
            await shared_client.aclose()

    mcp = MCPServer(
        name="WorkMate PM",
        instructions=(
            "Read-only Project Management and Analytics assistant for WorkMate. "
            "Use these tools to inspect projects, tasks, resource utilization, "
            "delivery risks, milestones, and employee evaluations."
        ),
        lifespan=lifespan,
    )

    def _get_client() -> WorkMateClient:
        return shared_client

    register_pm_tools(mcp, _get_client)
    register_project_tools(mcp, _get_client)
    register_hr_tools(mcp, _get_client)
    register_performance_tools(mcp, _get_client)

    @mcp.resource("workmate://pm/summary")
    async def pm_summary_resource() -> str:
        """Current month executive PM summary snapshot."""
        data = await shared_client.get("/pm/summary", params={"timeframe": "this_month"})
        return json.dumps(data, indent=2)

    @mcp.resource("workmate://pm/utilization/this_month")
    async def pm_utilization_resource() -> str:
        """Current month resource utilization snapshot."""
        data = await shared_client.get("/pm/utilization", params={"timeframe": "this_month"})
        return json.dumps(data, indent=2)

    @mcp.prompt()
    def weekly_delivery_risk_briefing() -> str:
        """Generate a weekly PM briefing covering delivery risks, pending tasks, and utilization."""
        return (
            "Prepare a concise weekly delivery briefing for WorkMate:\n"
            "1. Call `get_pm_summary(timeframe='this_week')` for high-level KPIs.\n"
            "2. Call `get_delivery_analytics(timeframe='this_week')` to identify overdue/blocked tasks and ETA risks.\n"
            "3. Call `get_resource_utilization(timeframe='this_week')` to highlight Over Capacity (>100%) and Under-utilized (<70%) team members.\n"
            "4. Summarize key risks, overloaded resources, and recommended task rebalancing."
        )

    @mcp.prompt()
    def project_health_check(project_id: int) -> str:
        """Inspect schedule health, milestones, and active tasks for a specific project."""
        return (
            f"Run a health check for WorkMate project ID {project_id}:\n"
            f"1. Call `get_project_details(project_id={project_id})`.\n"
            f"2. Call `get_project_schedule_health(project_id={project_id})`.\n"
            f"3. Call `get_project_tasks(project_id={project_id})` and `list_pm_milestones(project_id={project_id})`.\n"
            "4. Summarize progress, blocked or overdue tasks, and upcoming milestone risks."
        )

    return mcp


def create_http_app(server: MCPServer, host: str = "127.0.0.1"):
    """Build Streamable HTTP Starlette app with per-request Bearer token forwarding."""
    from starlette.middleware.base import BaseHTTPMiddleware
    from starlette.requests import Request

    app = server.streamable_http_app(host=host)

    class BearerForwardMiddleware(BaseHTTPMiddleware):
        async def dispatch(self, request: Request, call_next):
            auth_header = request.headers.get("authorization", "")
            token_ctx = None
            if auth_header.lower().startswith("bearer "):
                bearer = auth_header[7:].strip()
                if bearer:
                    token_ctx = request_bearer_token.set(bearer)
            try:
                return await call_next(request)
            finally:
                if token_ctx is not None:
                    request_bearer_token.reset(token_ctx)

    app.add_middleware(BearerForwardMiddleware)
    return app


def main() -> None:
    parser = argparse.ArgumentParser(description="WorkMate MCP Server")
    parser.add_argument(
        "--transport",
        choices=["stdio", "streamable-http"],
        default="stdio",
        help="MCP transport protocol (default: stdio)",
    )
    parser.add_argument(
        "--host",
        default="127.0.0.1",
        help="Host for streamable-http transport (default: 127.0.0.1)",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=8100,
        help="Port for streamable-http transport (default: 8100)",
    )
    args = parser.parse_args()

    server = create_server()
    if args.transport == "streamable-http":
        import uvicorn

        uvicorn.run(create_http_app(server, host=args.host), host=args.host, port=args.port)
    else:
        server.run(transport="stdio")


if __name__ == "__main__":
    main()
