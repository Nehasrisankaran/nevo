from __future__ import annotations

from typing import Any, Callable, Literal

from mcp.server.mcpserver import MCPServer
from mcp.types import ToolAnnotations

from workmate_mcp.client import WorkMateClient

READ_ONLY = ToolAnnotations(readOnlyHint=True, idempotentHint=True)


def register_hr_tools(mcp: MCPServer, get_client: Callable[[], WorkMateClient]) -> None:
    """Register read-only HR, Leave, Holidays, and Attendance tools."""

    @mcp.tool(annotations=READ_ONLY)
    async def list_employees(
        is_external: bool | None = None,
        status: str | None = None,
    ) -> dict[str, Any]:
        """List employees in the organization with optional is_external and status filters."""
        raw = await get_client().get("/employees")
        items = raw if isinstance(raw, list) else []
        compact: list[dict[str, Any]] = []
        for emp in items:
            user = emp.get("user") or {}
            emp_is_ext = bool(user.get("is_external", emp.get("is_external", False)))
            emp_status = emp.get("status")
            if is_external is not None and emp_is_ext != is_external:
                continue
            if status is not None and str(emp_status).lower() != status.lower():
                continue
            compact.append(
                {
                    "id": emp.get("id"),
                    "full_name": user.get("full_name") or emp.get("full_name"),
                    "email": user.get("email") or emp.get("email"),
                    "role": user.get("role"),
                    "is_external": emp_is_ext,
                    "employee_type": emp.get("employee_type"),
                    "status": emp_status,
                    "department_id": emp.get("department_id"),
                    "designation": emp.get("designation"),
                }
            )
        return {"total": len(compact), "employees": compact}

    @mcp.tool(annotations=READ_ONLY)
    async def get_employee_profile(emp_id: int) -> Any:
        """Get profile details for a specific employee by employee ID."""
        return await get_client().get(f"/employees/{emp_id}")

    @mcp.tool(annotations=READ_ONLY)
    async def get_employee_tasks(emp_id: int) -> Any:
        """List tasks assigned to a specific employee."""
        return await get_client().get(f"/employees/{emp_id}/tasks")

    @mcp.tool(annotations=READ_ONLY)
    async def get_employee_direct_reports(emp_id: int) -> Any:
        """List direct reports for a manager/employee by employee ID."""
        return await get_client().get(f"/employees/{emp_id}/direct-reports")

    @mcp.tool(annotations=READ_ONLY)
    async def list_leave_requests(
        scope: Literal["my", "pending", "all"] = "pending",
    ) -> Any:
        """List leave requests ('my' for current user, 'pending' for approvals, or 'all')."""
        return await get_client().get(f"/leave/requests/{scope}")

    @mcp.tool(annotations=READ_ONLY)
    async def get_leave_balances() -> Any:
        """Get employee leave balances across leave types."""
        return await get_client().get("/leave/balances")

    @mcp.tool(annotations=READ_ONLY)
    async def list_holidays() -> Any:
        """List organization holidays."""
        return await get_client().get("/holidays")

    @mcp.tool(annotations=READ_ONLY)
    async def get_attendance_records(
        scope: Literal["all", "my"] = "all",
        search: str | None = None,
        employee_id: int | None = None,
        department_id: int | None = None,
        date: str | None = None,
        from_date: str | None = None,
        to_date: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Any:
        """Query attendance records with optional date range (YYYY-MM-DD), employee, or department filters."""
        return await get_client().get(
            "/attendance",
            params={
                "scope": scope,
                "search": search,
                "employeeId": str(employee_id) if employee_id is not None else None,
                "departmentId": str(department_id) if department_id is not None else None,
                "date": date,
                "from": from_date,
                "to": to_date,
                "page": str(page),
                "pageSize": str(page_size),
            },
        )
