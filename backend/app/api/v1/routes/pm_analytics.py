from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func, or_, text
from typing import List, Dict, Any, Optional
from datetime import datetime, date, timedelta
import os
import sys

from app.services.teams_client import send_graph_email
from app.services.auth_teams import get_graph_token

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.models import User, Task, Project, Employee, TaskStatus, Milestone, EmployeeLeaveBalance

router = APIRouter(prefix="/pm", tags=["pm_analytics"])

def _get_pm_org_id(current_user: User) -> int:
    role_val = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role
    if role_val not in ("admin", "super_admin", "manager", "hr", "employee"):
        raise HTTPException(status_code=403, detail="Not authorized for PM analytics")
    if getattr(current_user, "is_external", False):
        raise HTTPException(status_code=403, detail="External users cannot view PM analytics")
    return current_user.organization_id


def _get_base_employee_filter(current_user: User):
    org_id = _get_pm_org_id(current_user)
    filters = [Employee.organization_id == org_id]
    if getattr(current_user.role, 'value', current_user.role) == "employee" and current_user.employee:
        filters.append(Employee.id == current_user.employee.id)
    return filters

def _get_base_task_query(db: Session, current_user: User):
    org_id = _get_pm_org_id(current_user)
    q = db.query(Task).join(Project).filter(Project.organization_id == org_id)
    if getattr(current_user.role, 'value', current_user.role) == "employee" and current_user.employee:
        emp_id = current_user.employee.id
        q = q.filter(
            or_(
                Task.assignees.any(Employee.id == emp_id),
                Task.assignee_id == emp_id,
                Task.created_by_id == current_user.id
            )
        )
    return q

def _get_base_milestone_query(db: Session, current_user: User):
    org_id = _get_pm_org_id(current_user)
    q = db.query(Milestone).join(Project).filter(Project.organization_id == org_id)
    if getattr(current_user.role, 'value', current_user.role) == "employee" and current_user.employee:
        emp_id = current_user.employee.id
        q = q.filter(
            or_(
                Milestone.owner_id == emp_id,
                Milestone.tasks.any(
                    or_(
                        Task.assignees.any(Employee.id == emp_id),
                        Task.assignee_id == emp_id
                    )
                )
            )
        )
    return q


def _get_date_range(timeframe: str):
    today = datetime.utcnow().date()
    if timeframe in ("week", "this_week"):
        start_date = today - timedelta(days=today.weekday())
        end_date = start_date + timedelta(days=6)
    elif timeframe in ("month", "this_month"):
        cal_start = today.replace(day=1)
        next_month = cal_start.replace(day=28) + timedelta(days=4)
        cal_end = next_month - timedelta(days=next_month.day)
        start_date = cal_start
        end_date = cal_end
    elif timeframe == "year":
        start_date = today.replace(month=1, day=1)
        end_date = today.replace(month=12, day=31)
    elif timeframe == "all":
        start_date = None
        end_date = None
    else:
        start_date = today
        end_date = today
    return start_date, end_date


def _safe_parse_task_date(val):
    if not val:
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    try:
        from dateutil.parser import parse
        return parse(str(val), dayfirst=False).date()
    except Exception:
        return None


@router.get("/summary")
def get_pm_summary(
    timeframe: str = "today",
    custom_start: Optional[str] = None,
    custom_end: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = _get_pm_org_id(current_user)
    
    # Base query for tasks in this org
    tasks_q = _get_base_task_query(db, current_user)
    all_tasks = tasks_q.all()
    
    today = datetime.utcnow().date()
    if timeframe == "custom" and custom_start:
        start_date = _safe_parse_task_date(custom_start)
        end_date = _safe_parse_task_date(custom_end or custom_start)
    else:
        start_date, end_date = _get_date_range(timeframe)

    if start_date and end_date:
        if start_date == end_date:
            date_label = start_date.strftime("%a, %d %b %Y")
        else:
            date_label = f"{start_date.strftime('%d %b %Y')} - {end_date.strftime('%d %b %Y')}"
    elif timeframe == "all" or not start_date:
        date_label = "All Time"
    else:
        date_label = "Custom Period"
    
    by_category = {
        "completed_or_other": 0,
        "in_progress": 0,
        "overdue": 0,
        "yet_to_start": 0,
        "due_today": 0
    }
    by_project = {}
    included_tasks = []

    for t in all_tasks:
        pname = t.project.name if t.project else "Unknown"
        if pname not in by_project:
            by_project[pname] = {
                "completed_or_other": 0,
                "in_progress": 0,
                "overdue": 0,
                "yet_to_start": 0,
                "due_today": 0
            }

        status = t.status.value if t.status else ""
        eta_val = _safe_parse_task_date(t.due_date)
        comp_val = _safe_parse_task_date(t.completed_at) or _safe_parse_task_date(t.updated_at) or eta_val

        cat = None
        if status in (TaskStatus.completed.value, "completed"):
            comp_date = _safe_parse_task_date(t.completed_at) or _safe_parse_task_date(t.updated_at) or eta_val
            if not start_date or not end_date:
                cat = "completed_or_other"
            elif comp_date and start_date <= comp_date <= end_date:
                cat = "completed_or_other"
            else:
                cat = "outside"
        else:
            if start_date and end_date:
                if not (eta_val and start_date <= eta_val <= end_date):
                    cat = "outside"

            if cat != "outside":
                if eta_val and eta_val < today:
                    cat = "overdue"
                elif eta_val and eta_val == today:
                    cat = "due_today"
                elif status in (TaskStatus.in_progress.value, "in_progress", "in_review", "qa_analysis", "blocked"):
                    cat = "in_progress"
                else:
                    cat = "yet_to_start"

        if cat not in (None, "completed_outside", "outside"):
            by_category[cat] += 1
            by_project[pname][cat] += 1
            included_tasks.append(t)

    # Calculate average utilization
    total_estimated = sum(t.estimated_hours or 0.0 for t in included_tasks)
    total_employees = db.query(Employee).filter(*_get_base_employee_filter(current_user)).count()
    standard_hours = total_employees * 40.0
    utilization_rate = (total_estimated / standard_hours) * 100 if standard_hours > 0 else 0.0

    total_in_scope = (
        by_category["in_progress"]
        + by_category["completed_or_other"]
        + by_category["overdue"]
        + by_category["yet_to_start"]
        + by_category["due_today"]
    )

    return {
        "summary": {
            "Total Active Tasks": by_category["in_progress"] + by_category["due_today"],
            "Completed Tasks": by_category["completed_or_other"],
            "Overdue Tasks": by_category["overdue"],
            "Total Scope": total_in_scope
        },
        "total_tasks": total_in_scope,
        "by_category": by_category,
        "by_project": by_project,
        "date_range": {
            "start": str(start_date) if start_date else None,
            "end": str(end_date) if end_date else None,
            "label": date_label,
            "timeframe": timeframe
        },
        "overall_utilization": round(utilization_rate, 1),
        "total_active_projects": len(by_project),
        "delivery_risk_index": round((by_category["overdue"] / total_in_scope * 10) if total_in_scope > 0 else 0.0, 1),
        "total_resources": total_employees
    }

@router.get("/utilization")
def get_pm_utilization(
    timeframe: str = "today",
    custom_start: str = None,
    custom_end: str = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    from datetime import datetime, timedelta
    from dateutil.parser import parse as dateutil_parse
    from sqlalchemy import or_
    from app.models.models import Holiday, LeaveRequest, Project, Task, EmploymentStatus, TaskStatus

    org_id = _get_pm_org_id(current_user)

    # ── Robust date parser for mixed formats ──────────────────
    def _robust_parse_date(val):
        """Parse date from mixed formats: '9/30/2026', '31-Aug-2026',
        '2026-09-29 00:00:00', datetime objects, date objects, etc."""
        if val is None:
            return None
        if isinstance(val, date) and not isinstance(val, datetime):
            return val
        if isinstance(val, datetime):
            return val.date()
        s = str(val).strip()
        if not s:
            return None
        # Try multiple parsing strategies
        for dayfirst in (False, True):
            try:
                return dateutil_parse(s, dayfirst=dayfirst).date()
            except Exception:
                continue
        return None

    # ── 1. Determine date range ───────────────────────────────
    if timeframe == "custom" and custom_start and custom_end:
        start_date = _robust_parse_date(custom_start)
        end_date = _robust_parse_date(custom_end)
        if not start_date or not end_date:
            start_date, end_date = _get_date_range("this_week")
    else:
        start_date, end_date = _get_date_range(timeframe)

    if isinstance(start_date, datetime):
        start_date = start_date.date()
    if isinstance(end_date, datetime):
        end_date = end_date.date()

    # ── Pre-fetch all tasks once for reuse ────────────────────
    all_tasks = _get_base_task_query(db, current_user).filter(
        Task.status != TaskStatus.cancelled
    ).all()

    # ── Parse all task dates and cache them ────────────────────
    task_date_cache = {}
    for t in all_tasks:
        t_start = _robust_parse_date(t.start_date)
        t_due = _robust_parse_date(t.due_date)
        if t_start and t_due:
            # Ensure start <= due
            if t_start > t_due:
                t_start, t_due = t_due, t_start
            task_date_cache[t.id] = (t_start, t_due)

    # ── Auto-detect data period if selected range has no tasks ─
    def _count_overlapping(sd, ed):
        count = 0
        for tid, (ts, td) in task_date_cache.items():
            if ts <= ed and td >= sd:
                count += 1
        return count

    original_start, original_end = start_date, end_date
    overlapping_count = _count_overlapping(start_date, end_date)
    effective_label = None

    if overlapping_count == 0 and task_date_cache:
        # Find the latest task period automatically
        all_task_starts = [ts for ts, td in task_date_cache.values()]
        all_task_ends = [td for ts, td in task_date_cache.values()]
        latest_end = max(all_task_ends)
        earliest_start = min(all_task_starts)

        # Try last month of data (month containing the latest task)
        auto_start = latest_end.replace(day=1)
        next_month = auto_start.replace(day=28) + timedelta(days=4)
        auto_end = next_month - timedelta(days=next_month.day)

        if _count_overlapping(auto_start, auto_end) > 0:
            start_date = auto_start
            end_date = auto_end
            effective_label = f"Auto: {start_date.strftime('%d %b')} – {end_date.strftime('%d %b %Y')} (latest data)"
        else:
            # Fallback: use full range of all task data
            start_date = earliest_start
            end_date = latest_end
            effective_label = f"Auto: {start_date.strftime('%d %b %Y')} – {end_date.strftime('%d %b %Y')} (all data)"

    # Generate working day list for the period
    date_list = [start_date + timedelta(days=x) for x in range((end_date - start_date).days + 1)]

    # ── Pre-fetch organization holidays ───────────────────────
    holidays = db.query(Holiday.date).filter(Holiday.organization_id == org_id).all()
    holiday_dates = set()
    for d in holidays:
        if d[0]:
            parsed = _robust_parse_date(d[0])
            if parsed:
                holiday_dates.add(parsed)

    # ── Pre-fetch employees ───────────────────────────────────
    employees = db.query(Employee).filter(
        *_get_base_employee_filter(current_user),
        Employee.status == EmploymentStatus.active
    ).all()

    employee_dict = {e.id: e for e in employees}

    # ── Calculate valid working days per employee ─────────────
    emp_valid_days = {}
    emp_valid_days_set = {}
    emp_capacity = {}

    for emp in employees:
        join_date = _robust_parse_date(emp.date_joined) or date(2000, 1, 1)

        # Approved leaves
        approved_leaves = db.query(LeaveRequest.start_date, LeaveRequest.end_date).filter(
            LeaveRequest.employee_id == emp.id,
            LeaveRequest.status == "Approved"
        ).all()

        leave_dates = set()
        for lv in approved_leaves:
            l_start = _robust_parse_date(lv.start_date)
            l_end = _robust_parse_date(lv.end_date)
            if l_start and l_end:
                current = l_start
                while current <= l_end:
                    leave_dates.add(current)
                    current += timedelta(days=1)

        valid_days = []
        for d in date_list:
            if d < join_date:
                continue
            if d.weekday() == 6:  # Exclude Sunday
                continue
            if d in holiday_dates:
                continue
            if d in leave_dates:
                continue
            valid_days.append(d)

        emp_valid_days[emp.id] = valid_days
        emp_valid_days_set[emp.id] = set(valid_days)
        emp_capacity[emp.id] = len(valid_days) * 8.5

    # ── Distribute task hours ─────────────────────────────────
    emp_allocated_hours = {e.id: 0.0 for e in employees}
    emp_tasks_completed = {e.id: 0 for e in employees}
    emp_tasks_in_progress = {e.id: 0 for e in employees}
    emp_total_tasks = {e.id: 0 for e in employees}
    emp_projects = {e.id: set() for e in employees}

    # Initialize all projects
    all_projects = db.query(Project).filter(Project.organization_id == org_id).all()
    project_allocations = {
        p.id: {"name": p.name, "allocated": 0.0, "employees": set()} for p in all_projects
    }

    for t in all_tasks:
        if t.id not in task_date_cache:
            continue

        t_start, t_due = task_date_cache[t.id]

        # Ensure task overlaps with selected period
        if t_start > end_date or t_due < start_date:
            continue

        # Get unique assignees
        unique_assignees = set()
        if t.assignee_id and t.assignee_id in employee_dict:
            unique_assignees.add(t.assignee_id)
        for a in t.assignees:
            if a.id in employee_dict:
                unique_assignees.add(a.id)

        if not unique_assignees:
            continue

        # Task valid working days (clipped to the reporting period)
        clipped_start = max(t_start, start_date)
        clipped_end = min(t_due, end_date)
        task_valid_days = []
        current = clipped_start
        while current <= clipped_end:
            if current.weekday() != 6 and current not in holiday_dates:
                task_valid_days.append(current)
            current += timedelta(days=1)

        if not task_valid_days:
            continue

        # Total task working days (for pro-rating estimated hours)
        total_task_working_days = 0
        scan = t_start
        while scan <= t_due:
            if scan.weekday() != 6 and scan not in holiday_dates:
                total_task_working_days += 1
            scan += timedelta(days=1)
        if total_task_working_days == 0:
            total_task_working_days = 1

        # Hours calculation
        task_estimated = t.estimated_hours
        if not task_estimated or task_estimated <= 0:
            task_estimated = total_task_working_days * 4.0
        daily_hours = task_estimated / total_task_working_days
        hours_per_assignee_per_day = daily_hours / len(unique_assignees)

        # Check completion
        is_completed = (t.status == TaskStatus.completed)
        completed_in_period = False
        if is_completed and t.completed_at:
            c_date = _robust_parse_date(t.completed_at)
            if c_date and start_date <= c_date <= end_date:
                completed_in_period = True

        is_in_progress = (t.status == TaskStatus.in_progress)

        for e_id in unique_assignees:
            # Only count working days where the employee was available
            overlap_days = sum(1 for d in task_valid_days if d in emp_valid_days_set[e_id])
            allocated = overlap_days * hours_per_assignee_per_day

            emp_allocated_hours[e_id] += allocated
            emp_projects[e_id].add(t.project_id)
            emp_total_tasks[e_id] += 1

            if completed_in_period:
                emp_tasks_completed[e_id] += 1
            if is_in_progress:
                emp_tasks_in_progress[e_id] += 1

            # Project tracking
            if t.project_id in project_allocations:
                project_allocations[t.project_id]["allocated"] += allocated
                project_allocations[t.project_id]["employees"].add(e_id)

    # ── Assemble Employee Metrics ─────────────────────────────
    per_employee = []
    total_allocated = 0.0
    total_capacity = 0.0
    status_counts = {"under_utilized": 0, "optimal": 0, "highly_utilized": 0, "over_capacity": 0}

    for emp in employees:
        capacity = emp_capacity[emp.id]
        allocated = emp_allocated_hours[emp.id]
        remaining = max(0.0, capacity - allocated)

        utilization = (allocated / capacity * 100) if capacity > 0 else 0.0
        total_allocated += allocated
        total_capacity += capacity

        if utilization < 70:
            status = "Under-utilized"
            status_counts["under_utilized"] += 1
        elif utilization < 90:
            status = "Optimal"
            status_counts["optimal"] += 1
        elif utilization <= 100:
            status = "Highly Utilized"
            status_counts["highly_utilized"] += 1
        else:
            status = "Over Capacity"
            status_counts["over_capacity"] += 1

        per_employee.append({
            "id": emp.id,
            "resource": emp.user.full_name if emp.user else "Unknown",
            "email": emp.user.email if emp.user else "",
            "available_capacity_hours": round(capacity, 2),
            "allocated_hours": round(allocated, 2),
            "remaining_capacity_hours": round(remaining, 2),
            "utilization_percentage": round(utilization, 2),
            "tasks_completed": emp_tasks_completed[emp.id],
            "tasks_in_progress": emp_tasks_in_progress[emp.id],
            "total_tasks": emp_total_tasks[emp.id],
            "projects_count": len(emp_projects[emp.id]),
            "status": status,
            "projects": [{"id": p_id, "name": project_allocations[p_id]["name"]} for p_id in emp_projects[emp.id] if p_id in project_allocations]
        })

    per_employee.sort(key=lambda x: x["utilization_percentage"], reverse=True)

    overall_utilization = (total_allocated / total_capacity * 100) if total_capacity > 0 else 0.0

    # ── Assemble Team Metrics ─────────────────────────────────
    team = {
        "total_employees": len(employees),
        "total_available_capacity": round(total_capacity, 2),
        "total_allocated_hours": round(total_allocated, 2),
        "total_remaining_capacity": max(0.0, round(total_capacity - total_allocated, 2)),
        "overall_utilization_percentage": round(overall_utilization, 2),
        "under_utilized_count": status_counts["under_utilized"],
        "optimal_count": status_counts["optimal"],
        "highly_utilized_count": status_counts["highly_utilized"],
        "over_capacity_count": status_counts["over_capacity"]
    }

    # ── Assemble Project Metrics ──────────────────────────────
    projects = []
    for p_id, p_data in project_allocations.items():
        if p_data["allocated"] <= 0 and len(p_data["employees"]) == 0:
            continue  # Skip projects with zero allocation
        alloc_pct = (p_data["allocated"] / total_allocated * 100) if total_allocated > 0 else 0.0
        projects.append({
            "project_id": p_id,
            "project_name": p_data["name"],
            "project_allocated_hours": round(p_data["allocated"], 2),
            "project_allocation_percentage": round(alloc_pct, 2),
            "employee_count": len(p_data["employees"])
        })

    projects.sort(key=lambda x: x["project_allocation_percentage"], reverse=True)

    # ── Build date range info ─────────────────────────────────
    if start_date == end_date:
        date_label = start_date.strftime("%a, %d %b %Y")
    else:
        date_label = f"{start_date.strftime('%d %b %Y')} – {end_date.strftime('%d %b %Y')}"

    return {
        "per_employee": per_employee,
        "team": team,
        "projects": projects,
        "date_range": {
            "start": str(start_date),
            "end": str(end_date),
            "label": effective_label or date_label,
            "timeframe": timeframe,
            "auto_adjusted": effective_label is not None
        }
    }


@router.get("/tasks/pending")
def get_pm_delivery_risks(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = _get_pm_org_id(current_user)
    today_str = datetime.utcnow().strftime("%Y-%m-%d")
    
    risks = db.query(Task).join(Project).filter(
        Project.organization_id == org_id,
        Task.status != TaskStatus.completed,
        or_(
            Task.due_date < today_str,
            Task.status == TaskStatus.blocked
        )
    ).all()
    
    from dateutil.parser import parse
    
    def _get_delay(due_date_str: str) -> int:
        if not due_date_str: return 0
        try:
            return (datetime.utcnow() - parse(due_date_str, dayfirst=False)).days
        except Exception:
            return 0

    return [
        {
            "id": r.id,
            "task": r.title,
            "project": r.project.name if r.project else "Unknown",
            "assignee": r.assignee.user.full_name if r.assignee and r.assignee.user else "Unassigned",
            "due_date": r.due_date,
            "status": r.status.value if r.status else "Unknown",
            "priority": r.priority.value if r.priority else "Unknown",
            "delay_days": _get_delay(r.due_date)
        }
        for r in risks
    ]

@router.get("/tasks")
def get_pm_tasks(
    timeframe: str = "today",
    custom_start: Optional[str] = None,
    custom_end: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = _get_pm_org_id(current_user)
    all_tasks = _get_base_task_query(db, current_user).all()
    
    today = datetime.utcnow().date()
    if timeframe == "custom" and custom_start:
        start_date = _safe_parse_task_date(custom_start)
        end_date = _safe_parse_task_date(custom_end or custom_start)
    else:
        start_date, end_date = _get_date_range(timeframe)
    from dateutil.parser import parse
    
    filtered_tasks = []
    for r in all_tasks:
        eta = _safe_parse_task_date(r.due_date)
        comp = _safe_parse_task_date(r.completed_at) or _safe_parse_task_date(r.updated_at) or eta
        status_val = r.status.value if hasattr(r.status, 'value') else r.status
        if status_val in (TaskStatus.completed.value, 'completed'):
            if not start_date or (comp and start_date <= comp <= end_date):
                filtered_tasks.append(r)
        else:
            if start_date and end_date:
                if eta and start_date <= eta <= end_date:
                    filtered_tasks.append(r)
            else:
                filtered_tasks.append(r)

    return {
        "tasks": [
            {
                "id": r.id,
                "task": r.title,
                "project": r.project.name if r.project else "Unknown",
                "assignee": r.assignee.user.full_name if r.assignee and r.assignee.user else "Unassigned",
                "eta": r.due_date,
                "status": r.status.value if r.status else "Unknown",
                "priority": r.priority.value if r.priority else "Unknown"
            }
            for r in filtered_tasks
        ]
    }

@router.get("/milestones")
def get_pm_milestones(
    project: str = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = _get_pm_org_id(current_user)
    
    q = _get_base_milestone_query(db, current_user)
    if project:
        q = q.filter(Project.name == project)
        
    milestones = q.all()
    return [
        {
            "id": m.id,
            "title": getattr(m, "name", getattr(m, "title", "Milestone")),
            "project": m.project.name if m.project else "Unknown",
            "date": str(m.target_date) if m.target_date else "",
            "status": m.status.value if hasattr(m.status, "value") else str(m.status or "upcoming"),
        }
        for m in milestones
    ]

@router.get("/employees")
def get_pm_employees(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = _get_pm_org_id(current_user)
    employees = db.query(Employee).filter(*_get_base_employee_filter(current_user)).all()
    result = []
    for emp in employees:
        if emp.user:
            result.append({
                "Employee Name": emp.user.full_name,
                "Department": emp.department.name if emp.department else "Department Not Assigned",
                "Role": emp.user.role.value if hasattr(emp.user.role, "value") else str(emp.user.role)
            })
    return {"employees": result}

@router.get("/delivery-analytics")
def get_pm_delivery_analytics(
    timeframe: str = "all",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    """
    Returns full delivery analytics dataset for executive overview, employee performance,
    project drill-downs, and deep analysis charts.
    """
    org_id = _get_pm_org_id(current_user)
    today = datetime.utcnow().date()
    from dateutil.parser import parse

    projects = db.query(Project).filter(Project.organization_id == org_id).all()
    employees = db.query(Employee).filter(*_get_base_employee_filter(current_user)).all()
    tasks = _get_base_task_query(db, current_user).all()
    milestones = _get_base_milestone_query(db, current_user).all()

    statusByProject = {}
    for p in projects:
        statusByProject[p.name] = {'completed': 0, 'in_progress': 0, 'not_started': 0, 'blocked': 0, 'in_review': 0}

    module_counts = {}
    emp_proj_map = {}

    emp_task_stats = {
        emp.id: {
            "assigned": 0, "completed": 0, "in_progress": 0, "blocked": 0,
            "overdue": 0, "reworks": 0, "cycle_time_days_total": 0.0
        }
        for emp in employees
    }

    proj_task_stats = {
        p.id: {
            "total": 0, "completed": 0, "in_progress": 0, "not_started": 0,
            "blocked": 0, "overdue": 0, "contributors": set()
        }
        for p in projects
    }

    priority_counts = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    type_counts = {"Feature": 0, "Bug": 0, "Enhancement": 0, "Tech Debt": 0}

    from sqlalchemy import text
    attendance_stats = {}
    try:
        query = text("""
            SELECT employee_id, status, COUNT(*) as cnt
            FROM attendance 
            WHERE status != 'weekend'
            GROUP BY employee_id, status
        """)
        result = db.execute(query).fetchall()
        for row in result:
            # row can be accessed via index or getattr, SQLAlchemy 2.0 returns Row objects
            eid = getattr(row, 'employee_id', row[0])
            st = str(getattr(row, 'status', row[1])).lower()
            cnt = getattr(row, 'cnt', row[2])
            
            if eid not in attendance_stats:
                attendance_stats[eid] = {"total": 0, "present": 0}
                
            attendance_stats[eid]["total"] += cnt
            if st in ('present', 'late', 'wfh'):
                attendance_stats[eid]["present"] += cnt
    except Exception as e:
        print("Attendance analytics error:", e)



    for t in tasks:
        pname = t.project.name if t.project else 'Unknown'
        pid = t.project_id
        if pname not in statusByProject:
            statusByProject[pname] = {'completed': 0, 'in_progress': 0, 'not_started': 0, 'blocked': 0, 'in_review': 0}

        s = (t.status.value if hasattr(t.status, 'value') else str(t.status or '')).lower()
        is_completed = 'complet' in s or 'done' in s
        is_in_progress = 'progress' in s
        is_blocked = 'block' in s
        is_review = 'review' in s

        if is_completed:
            statusByProject[pname]['completed'] += 1
        elif is_in_progress:
            statusByProject[pname]['in_progress'] += 1
        elif is_blocked:
            statusByProject[pname]['blocked'] += 1
        elif is_review:
            statusByProject[pname]['in_review'] += 1
        else:
            statusByProject[pname]['not_started'] += 1

        is_overdue = False
        if t.due_date and not is_completed:
            try:
                eta = parse(t.due_date, dayfirst=False).date()
                if eta < today:
                    is_overdue = True
            except:
                pass

        # Project stats
        if pid and pid in proj_task_stats:
            proj_task_stats[pid]["total"] += 1
            if is_completed:
                proj_task_stats[pid]["completed"] += 1
            elif is_in_progress:
                proj_task_stats[pid]["in_progress"] += 1
            elif is_blocked:
                proj_task_stats[pid]["blocked"] += 1
            else:
                proj_task_stats[pid]["not_started"] += 1
            if is_overdue:
                proj_task_stats[pid]["overdue"] += 1
            if t.assignee_id:
                proj_task_stats[pid]["contributors"].add(t.assignee_id)

        # Module stats
        mod_name = t.area_module
        if not mod_name and '-' in t.title:
            mod_name = t.title.split('-')[0].strip()
        if mod_name:
            key = (pname, mod_name)
            module_counts[key] = module_counts.get(key, 0) + 1

        # Employee stats
        if t.assignee_id and t.assignee_id in emp_task_stats:
            emp_task_stats[t.assignee_id]["assigned"] += 1
            if is_completed:
                emp_task_stats[t.assignee_id]["completed"] += 1
                if getattr(t, 'completed_at', None) and getattr(t, 'created_at', None):
                    days = (t.completed_at - t.created_at).total_seconds() / 86400.0
                    emp_task_stats[t.assignee_id]["cycle_time_days_total"] += max(0, days)
            elif is_in_progress:
                emp_task_stats[t.assignee_id]["in_progress"] += 1
            elif is_blocked:
                emp_task_stats[t.assignee_id]["blocked"] += 1
            if is_overdue:
                emp_task_stats[t.assignee_id]["overdue"] += 1
            emp_task_stats[t.assignee_id]["reworks"] += getattr(t, 'rework_count', 0) or 0
            
        p_val = getattr(t.priority, 'value', str(t.priority)).lower() if t.priority else ""
        if p_val == "critical": priority_counts["Critical"] += 1
        elif p_val == "high": priority_counts["High"] += 1
        elif p_val == "medium": priority_counts["Medium"] += 1
        elif p_val == "low": priority_counts["Low"] += 1
        else: priority_counts["Medium"] += 1

        t_val = getattr(t.task_type, 'value', str(t.task_type)).lower() if hasattr(t, 'task_type') and t.task_type else ""
        if "feature" in t_val: type_counts["Feature"] += 1
        elif "bug" in t_val: type_counts["Bug"] += 1
        elif "enhance" in t_val: type_counts["Enhancement"] += 1
        elif "debt" in t_val: type_counts["Tech Debt"] += 1
        else: type_counts["Feature"] += 1

        # empProj mapping
        emp_name = t.assignee.user.full_name if (t.assignee and t.assignee.user) else "Unknown"
        ep_key = (pname, emp_name)
        if ep_key not in emp_proj_map:
            emp_proj_map[ep_key] = {"total": 0, "completed": 0}
        emp_proj_map[ep_key]["total"] += 1
        if is_completed:
            emp_proj_map[ep_key]["completed"] += 1

    projects_list = []
    for p in projects:
        st = proj_task_stats.get(p.id, {"total": 0, "completed": 0, "in_progress": 0, "not_started": 0, "blocked": 0, "overdue": 0, "contributors": set()})
        tot = st["total"]
        comp = st["completed"]
        prog = round((comp / tot * 100), 1) if tot > 0 else 0.0
        projects_list.append({
            "project_name": p.name,
            "total_tasks": tot,
            "completed": comp,
            "in_progress": st["in_progress"],
            "not_started": st["not_started"],
            "blocked": st["blocked"],
            "overdue": st["overdue"],
            "contributors": len(st["contributors"]),
            "progress_%": prog
        })

    employees_list = []
    for emp in employees:
        name = emp.user.full_name if (emp.user and emp.user.full_name) else f"Employee {emp.id}"
        st = emp_task_stats.get(emp.id, {"assigned": 0, "completed": 0, "in_progress": 0, "blocked": 0, "overdue": 0, "reworks": 0, "cycle_time_days_total": 0.0})
        ass = st["assigned"]
        cmp = st["completed"]
        c_rate = round((cmp / ass * 100), 1) if ass > 0 else 0.0
        
        avg_cycle = round(st["cycle_time_days_total"] / cmp, 1) if cmp > 0 else 0.0
        att_stat = attendance_stats.get(emp.id, {"total": 0, "present": 0})
        att_pct = round((att_stat["present"] / att_stat["total"] * 100), 1) if att_stat["total"] > 0 else 0.0
        
        employees_list.append({
            "employee_name": name,
            "tasks_assigned": ass,
            "tasks_completed": cmp,
            "tasks_in_progress": st["in_progress"],
            "tasks_blocked": st["blocked"],
            "tasks_overdue": st["overdue"],
            "avg_cycle_time_days": avg_cycle,
            "reworks": st["reworks"],
            "completion_rate_%": c_rate,
            "present_days": att_stat["present"],
            "late_days": 0,
            "leave_days": att_stat["total"] - att_stat["present"],
            "wfh_days": 0,
            "attendance_%": att_pct,
            "designation": emp.designation or "Developer",
            "department": emp.department.name if emp.department else "Engineering"
        })

    employees_list.sort(key=lambda x: x["tasks_completed"], reverse=True)

    module_by_project = [
        {"project_name": k[0], "area_module": k[1], "count": v}
        for k, v in sorted(module_counts.items(), key=lambda item: item[1], reverse=True)
    ]

    emp_proj_list = [
        {"project_name": k[0], "assignee_name": k[1], "total": v["total"], "completed": v["completed"]}
        for k, v in emp_proj_map.items()
    ]

    milestones_list = [
        {
            "milestone_id": m.id,
            "project_id": m.project_id,
            "project_name": m.project.name if m.project else "Unknown",
            "milestone_name": getattr(m, "name", getattr(m, "title", "Milestone")),
            "target_date": str(m.target_date) if m.target_date else "",
            "status": m.status.value if hasattr(m.status, "value") else str(m.status or "in_progress")
        }
        for m in milestones
    ]

    return {
        "employees": employees_list,
        "projects": projects_list,
        "statusByProject": statusByProject,
        "moduleByProject": module_by_project,
        "milestones": milestones_list,
        "empProj": emp_proj_list,
        "priority_counts": priority_counts,
        "type_counts": type_counts,
    }


@router.post("/reports/trigger-daily")
def trigger_daily_report(db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    test_email = os.getenv("TEST_TEAMS_EMAIL", "test@fanamdigital.com")
    subject = "Fanam Project Tracker — Daily Consolidated Report"
    
    org_id = _get_pm_org_id(current_user)
    
    from sqlalchemy.orm import selectinload
    employees = db.query(Employee).filter(*_get_base_employee_filter(current_user)).options(
        selectinload(Employee.user),
        selectinload(Employee.assigned_tasks).selectinload(Task.project)
    ).all()
    
    from datetime import datetime
    try:
        from dateutil import tz
        ist_tz = tz.gettz('Asia/Kolkata')
        now_ist = datetime.now(tz=ist_tz).strftime('%d-%b-%Y %H:%M IST')
    except ImportError:
        now_ist = datetime.utcnow().strftime('%d-%b-%Y %H:%M UTC')
    
    today_str = datetime.utcnow().strftime("%Y-%m-%d")
    
    html_lines = []
    html_lines.append(f'''
    <html>
    <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; padding: 20px;">
        <div style="background-color: white; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; max-width: 1200px; margin: auto; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
            <div style="border-bottom: 2px solid #e2e8f0; padding: 20px 25px; background-color: #ffffff;">
                <h1 style="margin: 0; color: #1e1b4b; font-size: 24px;">Daily Resource & Work Report</h1>
                <div style="color: #64748b; font-size: 14px; margin-top: 5px;">Generated on {now_ist}</div>
            </div>
            <div style="padding: 25px;">
    ''')

    # Calculate Company Snapshot KPIs
    total_employees = len(employees)
    tasks_completed = 0
    total_allocated_hours = 0
    total_blocked = 0
    total_overdue = 0
    
    emp_stats = []
    completed_tasks = []
    
    for emp in employees:
        if not emp.user: continue
        
        raw_tasks = emp.assigned_tasks or []
        tasks = []
        for t in raw_tasks:
            if t.status != TaskStatus.completed:
                tasks.append(t)
            else:
                comp_date = str(t.completed_at)[:10] if getattr(t, 'completed_at', None) else (str(t.updated_at)[:10] if getattr(t, 'updated_at', None) else "")
                if comp_date == today_str:
                    tasks.append(t)
                    
        emp_completed = 0
        emp_in_progress = 0
        emp_blocked = 0
        emp_overdue = 0
        emp_allocated_hours = 0
        
        projects_set = set()
        
        for t in tasks:
            if t.project: projects_set.add(t.project.name)
            
            if t.status == TaskStatus.completed:
                emp_completed += 1
                completed_tasks.append((emp.user.full_name, t.project.name if t.project else "Unknown", t.title, t.estimated_hours or 0))
            else:
                emp_allocated_hours += float(t.estimated_hours or 0)
                if t.status == TaskStatus.in_progress:
                    emp_in_progress += 1
                elif t.status == TaskStatus.blocked:
                    emp_blocked += 1
                if t.due_date and str(t.due_date) < today_str:
                    emp_overdue += 1
                    
        tasks_completed += emp_completed
        total_allocated_hours += emp_allocated_hours
        total_blocked += emp_blocked
        total_overdue += emp_overdue
        
        capacity = 8.0 # Standard daily capacity
        utilization = (emp_allocated_hours / capacity) * 100 if capacity > 0 else 0
        
        emp_stats.append({
            'emp': emp,
            'name': emp.user.full_name or "Unknown",
            'projects': ", ".join(projects_set)[:30],
            'capacity': capacity,
            'allocated': emp_allocated_hours,
            'done': emp_completed,
            'in_progress': emp_in_progress,
            'blocked': emp_blocked,
            'overdue': emp_overdue,
            'utilization': utilization
        })
        
    total_capacity = total_employees * 8.0
    avg_utilization = (total_allocated_hours / total_capacity) * 100 if total_capacity > 0 else 0
    
    under_utilized = sum(1 for e in emp_stats if e['utilization'] < 70)
    over_capacity = sum(1 for e in emp_stats if e['utilization'] > 110)

    # A. Company Snapshot
    html_lines.append(f'''
                <h3 style="color: #334155; margin-top: 0; font-size: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 5px;">A. Company Snapshot</h3>
                <table style="width: 100%; text-align: left; margin-bottom: 30px;">
                    <tr>
                        <td style="padding: 15px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
                            <div style="font-size: 12px; color: #64748b;">Total Employees</div>
                            <div style="font-size: 20px; font-weight: bold; color: #0f172a;">{total_employees}</div>
                        </td>
                        <td style="padding: 15px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
                            <div style="font-size: 12px; color: #64748b;">Total Capacity</div>
                            <div style="font-size: 20px; font-weight: bold; color: #0f172a;">{total_capacity} hrs</div>
                        </td>
                        <td style="padding: 15px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
                            <div style="font-size: 12px; color: #64748b;">Allocated Hours</div>
                            <div style="font-size: 20px; font-weight: bold; color: #0f172a;">{total_allocated_hours} hrs</div>
                        </td>
                        <td style="padding: 15px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
                            <div style="font-size: 12px; color: #64748b;">Tasks Completed</div>
                            <div style="font-size: 20px; font-weight: bold; color: #0f172a;">{tasks_completed}</div>
                        </td>
                        <td style="padding: 15px; background: #e0e7ff; border: 1px solid #c7d2fe; border-radius: 6px;">
                            <div style="font-size: 12px; color: #4f46e5;">Avg. Utilization</div>
                            <div style="font-size: 20px; font-weight: bold; color: #4338ca;">{avg_utilization:.0f}%</div>
                        </td>
                    </tr>
                </table>
    ''')

    # D. Attention Required (Putting it higher for visibility)
    html_lines.append(f'''
                <h3 style="color: #334155; margin-top: 0; font-size: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 5px;">B. Attention Required</h3>
                <div style="background-color: #fff1f2; border: 1px solid #fecdd3; padding: 15px; border-radius: 6px; margin-bottom: 30px;">
                    <ul style="margin: 0; padding-left: 20px; color: #9f1239; font-weight: bold; font-size: 14px;">
                        <li style="margin-bottom: 5px;">🔴 {total_blocked} blocked tasks requiring unblocking</li>
                        <li style="margin-bottom: 5px;">🔴 {total_overdue} overdue tasks</li>
                        <li style="margin-bottom: 5px; color: #b45309;">🟠 {under_utilized} employees below utilization threshold (< 70%)</li>
                        <li style="color: #b45309;">🟠 {over_capacity} employees over allocated capacity (> 110%)</li>
                    </ul>
                </div>
    ''')

    # B. Employee Status Summary
    html_lines.append('''
                <h3 style="color: #334155; margin-top: 0; font-size: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 5px;">C. Employee Status Summary</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 30px;">
                    <thead>
                        <tr style="background-color: #f1f5f9; color: #475569; text-align: left;">
                            <th style="padding: 8px; border: 1px solid #e2e8f0;">Employee</th>
                            <th style="padding: 8px; border: 1px solid #e2e8f0;">Projects</th>
                            <th style="padding: 8px; border: 1px solid #e2e8f0;">Capacity</th>
                            <th style="padding: 8px; border: 1px solid #e2e8f0;">Allocated</th>
                            <th style="padding: 8px; border: 1px solid #e2e8f0;">Done</th>
                            <th style="padding: 8px; border: 1px solid #e2e8f0;">In Prog</th>
                            <th style="padding: 8px; border: 1px solid #e2e8f0;">Blocked</th>
                            <th style="padding: 8px; border: 1px solid #e2e8f0;">Utilization</th>
                        </tr>
                    </thead>
                    <tbody>
    ''')
    for e in emp_stats:
        util_color = "#166534" if 80 <= e['utilization'] <= 110 else ("#b45309" if e['utilization'] > 110 else "#991b1b")
        html_lines.append(f'''
                        <tr>
                            <td style="padding: 8px; border: 1px solid #e2e8f0; font-weight: bold; color: #1e293b;">{e['name']}</td>
                            <td style="padding: 8px; border: 1px solid #e2e8f0; color: #64748b;">{e['projects']}</td>
                            <td style="padding: 8px; border: 1px solid #e2e8f0;">{e['capacity']}</td>
                            <td style="padding: 8px; border: 1px solid #e2e8f0;">{e['allocated']}</td>
                            <td style="padding: 8px; border: 1px solid #e2e8f0;">{e['done']}</td>
                            <td style="padding: 8px; border: 1px solid #e2e8f0;">{e['in_progress']}</td>
                            <td style="padding: 8px; border: 1px solid #e2e8f0;">{e['blocked']}</td>
                            <td style="padding: 8px; border: 1px solid #e2e8f0; font-weight: bold; color: {util_color};">{e['utilization']:.0f}%</td>
                        </tr>
        ''')
    html_lines.append('''
                    </tbody>
                </table>
    ''')

    # Detailed Drill Down
    html_lines.append('''
                <h3 style="color: #1e293b; margin-top: 40px; margin-bottom: 6px; font-size: 18px; font-weight: 700; border-bottom: 2px solid #cbd5e1; padding-bottom: 8px;">D. Detailed Employee Drill-down</h3>
                <p style="color: #64748b; font-size: 13px; margin-top: 0; margin-bottom: 25px;">Sprint workload breakdown, daily velocity, and delivery timelines across team members.</p>
    ''')

    # Sort employees by name for the drill-down
    sorted_employees = sorted(employees, key=lambda e: e.user.full_name if e.user and e.user.full_name else "")

    active_emp_cards = []
    bench_emp_list = []

    def _fmt_clean_date(d_val):
        if not d_val or str(d_val).strip() in ("-", "None", ""):
            return None
        s = str(d_val)[:10].strip()
        try:
            dt = datetime.strptime(s, "%Y-%m-%d")
            return dt.strftime("%d-%b-%Y")
        except Exception:
            return s

    for emp in sorted_employees:
        if not emp.user or not emp.user.full_name:
            continue

        raw_tasks = emp.assigned_tasks or []
        total_assigned = len(raw_tasks)
        all_time_completed = sum(1 for t in raw_tasks if t.status == TaskStatus.completed)

        completed_today = 0
        for t in raw_tasks:
            if t.status == TaskStatus.completed:
                comp_date = str(t.completed_at)[:10] if getattr(t, 'completed_at', None) else (str(t.updated_at)[:10] if getattr(t, 'updated_at', None) else "")
                if comp_date == today_str:
                    completed_today += 1

        active_tasks = [t for t in raw_tasks if t.status != TaskStatus.completed]
        active_count = len(active_tasks)

        if active_count == 0:
            bench_emp_list.append({
                "name": emp.user.full_name,
                "total_assigned": total_assigned,
                "completed": all_time_completed
            })
            continue

        in_progress = sum(1 for t in active_tasks if t.status == TaskStatus.in_progress)
        yet_to_start = sum(1 for t in active_tasks if t.status in (TaskStatus.not_started, TaskStatus.blocked))
        overdue = sum(1 for t in active_tasks if t.due_date and str(t.due_date)[:10] < today_str)

        emp_name = emp.user.full_name
        overdue_badge = f'<span style="display: inline-block; background-color: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; padding: 3px 9px; border-radius: 12px; font-size: 11px; font-weight: 700; margin-left: 4px;">⚠️ {overdue} Overdue</span>' if overdue > 0 else ""

        card_html = f'''
        <div style="background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 24px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.04);">
            <!-- Card Header Banner -->
            <table style="width: 100%; border-collapse: collapse; background-color: #f8fafc; border-bottom: 1px solid #e2e8f0;">
                <tr>
                    <td style="padding: 12px 16px; text-align: left; vertical-align: middle;">
                        <span style="font-size: 14px; font-weight: 700; color: #1e1b4b;">👤 {emp_name}</span>
                        <span style="font-size: 11px; color: #64748b; font-weight: 600; margin-left: 8px; background-color: #e2e8f0; padding: 2px 8px; border-radius: 4px;">{total_assigned} Total &middot; {active_count} Active</span>
                    </td>
                    <td style="padding: 12px 16px; text-align: right; vertical-align: middle; white-space: nowrap;">
                        <span style="display: inline-block; background-color: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; padding: 3px 9px; border-radius: 12px; font-size: 11px; font-weight: 700; margin-left: 4px;">✔ {all_time_completed} Completed ({completed_today} today)</span>
                        <span style="display: inline-block; background-color: #ffedd5; color: #c2410c; border: 1px solid #fed7aa; padding: 3px 9px; border-radius: 12px; font-size: 11px; font-weight: 700; margin-left: 4px;">🕒 {in_progress} In Progress</span>
                        <span style="display: inline-block; background-color: #fef9c3; color: #a16207; border: 1px solid #fef08a; padding: 3px 9px; border-radius: 12px; font-size: 11px; font-weight: 700; margin-left: 4px;">⏳ {yet_to_start} Yet to Start</span>
                        {overdue_badge}
                    </td>
                </tr>
            </table>

            <!-- 4-Column Streamlined Task Table -->
            <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
                <thead>
                    <tr style="background-color: #ffffff; color: #64748b; text-align: left; font-weight: 600; border-bottom: 1px solid #e2e8f0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;">
                        <th style="padding: 10px 16px; width: 16%;">Project</th>
                        <th style="padding: 10px 16px; width: 48%;">Task &amp; Details</th>
                        <th style="padding: 10px 16px; width: 16%;">Status</th>
                        <th style="padding: 10px 16px; width: 20%;">Timeline &amp; Alerts</th>
                    </tr>
                </thead>
                <tbody>
        '''

        for t in active_tasks:
            proj_name = t.project.name if t.project and t.project.name else "General"
            title = (t.title or "").strip()
            desc = (t.description or "").strip()
            desc_html = f'<div style="font-size: 11px; color: #64748b; margin-top: 4px; line-height: 1.35;">{desc}</div>' if desc and desc.lower() != title.lower() else ""

            if t.status == TaskStatus.in_progress:
                status_html = '<span style="display: inline-block; background-color: #fff7ed; color: #c2410c; border: 1px solid #ffedd5; padding: 3px 9px; border-radius: 6px; font-weight: 700; font-size: 11px;">🕒 In Progress</span>'
            elif t.status == TaskStatus.blocked:
                status_html = '<span style="display: inline-block; background-color: #fee2e2; color: #991b1b; border: 1px solid #fecaca; padding: 3px 9px; border-radius: 6px; font-weight: 700; font-size: 11px;">🛑 On Hold</span>'
            else:
                status_html = '<span style="display: inline-block; background-color: #f8fafc; color: #475569; border: 1px solid #e2e8f0; padding: 3px 9px; border-radius: 6px; font-weight: 600; font-size: 11px;">⏳ Not Started</span>'

            start_clean = _fmt_clean_date(t.start_date)
            eta_clean = _fmt_clean_date(t.due_date)

            is_overdue = t.due_date and str(t.due_date)[:10] < today_str
            overdue_tag = ""
            if is_overdue:
                try:
                    eta_dt = datetime.strptime(str(t.due_date)[:10], "%Y-%m-%d").date()
                    curr_dt = datetime.strptime(today_str, "%Y-%m-%d").date()
                    days_diff = (curr_dt - eta_dt).days
                    overdue_tag = f'<div style="margin-top: 4px;"><span style="background-color: #fee2e2; color: #dc2626; border: 1px solid #fecaca; padding: 2px 7px; border-radius: 4px; font-size: 10px; font-weight: 700;">⚠️ Overdue ({days_diff}d)</span></div>'
                except Exception:
                    overdue_tag = '<div style="margin-top: 4px;"><span style="background-color: #fee2e2; color: #dc2626; border: 1px solid #fecaca; padding: 2px 7px; border-radius: 4px; font-size: 10px; font-weight: 700;">⚠️ Overdue</span></div>'

            if start_clean and eta_clean:
                timeline_html = f'<div style="font-size: 11px; color: #334155; font-weight: 600;">{start_clean} &rarr; <span style="color: {"#dc2626" if is_overdue else "#334155"};">{eta_clean}</span></div>'
            elif eta_clean:
                timeline_html = f'<div style="font-size: 11px;"><span style="color: #64748b;">Due:</span> <span style="font-weight: 600; color: {"#dc2626" if is_overdue else "#334155"};">{eta_clean}</span></div>'
            elif start_clean:
                timeline_html = f'<div style="font-size: 11px;"><span style="color: #64748b;">Started:</span> <span style="font-weight: 600; color: #334155;">{start_clean}</span></div>'
            else:
                timeline_html = '<span style="color: #94a3b8; font-size: 11px;">&mdash;</span>'

            timeline_block = f'{timeline_html}{overdue_tag}'

            card_html += f'''
                    <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 12px 16px; vertical-align: top;">
                            <span style="display: inline-block; background-color: #e0e7ff; color: #3730a3; padding: 3px 8px; border-radius: 4px; font-weight: 600; font-size: 11px; border: 1px solid #c7d2fe;">{proj_name}</span>
                        </td>
                        <td style="padding: 12px 16px; vertical-align: top;">
                            <div style="font-weight: 600; color: #0f172a; font-size: 13px; line-height: 1.4;">{title}</div>
                            {desc_html}
                        </td>
                        <td style="padding: 12px 16px; vertical-align: top; white-space: nowrap;">
                            {status_html}
                        </td>
                        <td style="padding: 12px 16px; vertical-align: top;">
                            {timeline_block}
                        </td>
                    </tr>
            '''

        card_html += '''
                </tbody>
            </table>
        </div>
        '''
        active_emp_cards.append(card_html)

    html_lines.extend(active_emp_cards)

    # Available / Bench Team Members Section
    if bench_emp_list:
        bench_rows = ""
        for i in range(0, len(bench_emp_list), 3):
            bench_rows += "<tr>"
            chunk = bench_emp_list[i:i+3]
            for b in chunk:
                comp_tag = f"✔ {b['completed']} completed to date" if b['completed'] > 0 else "0 tasks assigned"
                bench_rows += f'''
                <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; width: 33.33%; vertical-align: middle;">
                    <div style="font-weight: 700; color: #1e293b; font-size: 12px;">👤 {b['name']}</div>
                    <div style="color: #64748b; font-size: 11px; margin-top: 2px;">
                        <span style="color: #166534; font-weight: 600;">{comp_tag}</span> &bull; <span style="color: #475569;">🟢 Available</span>
                    </div>
                </td>
                '''
            if len(chunk) < 3:
                for _ in range(3 - len(chunk)):
                    bench_rows += '<td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; width: 33.33%;"></td>'
            bench_rows += "</tr>"

        html_lines.append(f'''
        <div style="margin-top: 35px; background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 18px 20px;">
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;">
                <tr>
                    <td style="text-align: left; vertical-align: middle;">
                        <span style="font-size: 14px; font-weight: 700; color: #0f172a;">🟢 Available Team Members &bull; No Active Backlog</span>
                    </td>
                    <td style="text-align: right; vertical-align: middle;">
                        <span style="font-size: 11px; color: #166534; font-weight: 700; background-color: #dcfce7; border: 1px solid #bbf7d0; padding: 3px 10px; border-radius: 12px;">{len(bench_emp_list)} Members Ready for Assignment</span>
                    </td>
                </tr>
            </table>
            <table style="width: 100%; border-collapse: collapse; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden;">
                <tbody>
                    {bench_rows}
                </tbody>
            </table>
        </div>
        ''')

    html_lines.append('''
            </div>
        </div>
    </body>
    </html>
    ''')
    
    body = "".join(html_lines)
    
    res = send_graph_email(subject, [test_email], body)
    if not res.get("ok"):
        raise HTTPException(status_code=500, detail=res.get("error", "Email send failed"))
        
    return {"status": "success", "message": f"Daily report sent via Graph API to {test_email}"}

@router.post("/reports/trigger-weekly")
def trigger_weekly_report(db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    test_email = os.getenv("TEST_TEAMS_EMAIL", "test@fanamdigital.com")
    subject = "Fanam Project Tracker — Weekly Consolidated Report"
    
    org_id = _get_pm_org_id(current_user)
    
    from sqlalchemy.orm import selectinload
    employees = db.query(Employee).filter(*_get_base_employee_filter(current_user)).options(
        selectinload(Employee.user),
        selectinload(Employee.assigned_tasks).selectinload(Task.project)
    ).all()
    
    from datetime import datetime, timedelta
    try:
        from dateutil import tz
        ist_tz = tz.gettz('Asia/Kolkata')
        now_ist = datetime.now(tz=ist_tz).strftime('%d-%b-%Y %H:%M IST')
    except ImportError:
        now_ist = datetime.utcnow().strftime('%d-%b-%Y %H:%M UTC')
    
    today_str = datetime.utcnow().strftime("%Y-%m-%d")
    
    # Calculate start and end of this week (Monday to Sunday)
    today = datetime.utcnow().date()
    start_of_week = (today - timedelta(days=today.weekday())).strftime("%Y-%m-%d")
    end_of_week = (today + timedelta(days=6 - today.weekday())).strftime("%Y-%m-%d")
    today_str = datetime.utcnow().strftime("%Y-%m-%d")
    
    html_lines = []
    html_lines.append(f'''
    <html>
    <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; padding: 20px;">
        <div style="background-color: white; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; max-width: 1200px; margin: auto; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
            <div style="border-bottom: 2px solid #e2e8f0; padding: 20px 25px; background-color: #ffffff;">
                <h1 style="margin: 0; color: #1e1b4b; font-size: 24px;">Weekly Resource & Delivery Report</h1>
                <div style="color: #64748b; font-size: 14px; margin-top: 5px;">Generated on {now_ist}</div>
            </div>
            <div style="padding: 25px;">
    ''')

    total_employees = len(employees)
    
    emp_stats = []
    proj_stats = {}
    
    for emp in employees:
        if not emp.user: continue
        
        raw_tasks = emp.assigned_tasks or []
        tasks = []
        for t in raw_tasks:
            if t.status == TaskStatus.completed:
                comp_date = str(t.completed_at)[:10] if getattr(t, 'completed_at', None) else (str(t.updated_at)[:10] if getattr(t, 'updated_at', None) else "")
                if start_of_week <= comp_date <= end_of_week:
                    tasks.append(t)
            else:
                due = str(t.due_date)[:10] if getattr(t, 'due_date', None) else ""
                start = str(t.start_date)[:10] if getattr(t, 'start_date', None) else ""
                updated = str(t.updated_at)[:10] if getattr(t, 'updated_at', None) else ""
                created = str(t.created_at)[:10] if getattr(t, 'created_at', None) else ""
                
                is_relevant_this_week = False
                if t.status == TaskStatus.in_progress:
                    is_relevant_this_week = True
                elif start and start <= end_of_week and (not due or due >= start_of_week):
                    is_relevant_this_week = True
                elif due and start_of_week <= due <= end_of_week:
                    is_relevant_this_week = True
                elif updated >= start_of_week or created >= start_of_week:
                    is_relevant_this_week = True
                    
                if is_relevant_this_week:
                    tasks.append(t)
                    
        emp_completed = 0
        emp_pending = 0
        emp_blocked = 0
        emp_overdue = 0
        emp_allocated_hours = 0
        
        for t in tasks:
            proj_name = t.project.name if t.project else "Unknown"
            if proj_name not in proj_stats:
                proj_stats[proj_name] = {'emps': set(), 'capacity': 0, 'allocated': 0, 'completed': 0, 'pending': 0, 'blocked': 0}
            
            proj_stats[proj_name]['emps'].add(emp.user.full_name)
            
            if t.status == TaskStatus.completed:
                emp_completed += 1
                proj_stats[proj_name]['completed'] += 1
            else:
                hrs = float(t.estimated_hours or 0)
                if hrs <= 0:
                    hrs = 8.5
                emp_allocated_hours += hrs
                proj_stats[proj_name]['allocated'] += hrs
                emp_pending += 1
                proj_stats[proj_name]['pending'] += 1
                if t.status == TaskStatus.blocked:
                    emp_blocked += 1
                    proj_stats[proj_name]['blocked'] += 1
                if t.due_date and str(t.due_date) < today_str:
                    emp_overdue += 1
        
        capacity = 51.0 # 6 days * 8.5 hours
        utilization = (emp_allocated_hours / capacity) * 100 if capacity > 0 else 0
        
        emp_stats.append({
            'name': emp.user.full_name or "Unknown",
            'capacity': capacity,
            'allocated': emp_allocated_hours,
            'done': emp_completed,
            'pending': emp_pending,
            'blocked': emp_blocked,
            'overdue': emp_overdue,
            'utilization': utilization
        })
        
    for p_name, p_data in proj_stats.items():
        p_data['capacity'] = len(p_data['emps']) * 51.0
        p_data['utilization'] = (p_data['allocated'] / p_data['capacity']) * 100 if p_data['capacity'] > 0 else 0
        p_data['emp_count'] = len(p_data['emps'])
        
    total_capacity = total_employees * 51.0
    total_allocated = sum(e['allocated'] for e in emp_stats)
    total_completed = sum(e['done'] for e in emp_stats)
    total_pending = sum(e['pending'] for e in emp_stats)
    total_blocked = sum(e['blocked'] for e in emp_stats)
    total_overdue = sum(e['overdue'] for e in emp_stats)
    avg_utilization = (total_allocated / total_capacity) * 100 if total_capacity > 0 else 0

    # A. Weekly Company Snapshot
    html_lines.append(f'''
                <h3 style="color: #334155; margin-top: 0; font-size: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 5px;">A. Weekly Company Snapshot</h3>
                <div style="display: flex; gap: 15px; margin-bottom: 30px; flex-wrap: wrap;">
                    <div style="flex: 1; min-width: 120px; padding: 15px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
                        <div style="font-size: 11px; color: #64748b; text-transform: uppercase;">Employees</div>
                        <div style="font-size: 22px; font-weight: bold; color: #0f172a;">{total_employees}</div>
                    </div>
                    <div style="flex: 1; min-width: 120px; padding: 15px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
                        <div style="font-size: 11px; color: #64748b; text-transform: uppercase;">Total Capacity</div>
                        <div style="font-size: 22px; font-weight: bold; color: #0f172a;">{total_capacity:g} hrs</div>
                    </div>
                    <div style="flex: 1; min-width: 120px; padding: 15px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
                        <div style="font-size: 11px; color: #64748b; text-transform: uppercase;">Allocated</div>
                        <div style="font-size: 22px; font-weight: bold; color: #0f172a;">{total_allocated:g} hrs</div>
                    </div>
                    <div style="flex: 1; min-width: 120px; padding: 15px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 6px;">
                        <div style="font-size: 11px; color: #059669; text-transform: uppercase;">Tasks Completed</div>
                        <div style="font-size: 22px; font-weight: bold; color: #065f46;">{total_completed}</div>
                    </div>
                    <div style="flex: 1; min-width: 120px; padding: 15px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 6px;">
                        <div style="font-size: 11px; color: #dc2626; text-transform: uppercase;">Tasks Pending</div>
                        <div style="font-size: 22px; font-weight: bold; color: #991b1b;">{total_pending}</div>
                    </div>
                    <div style="flex: 1; min-width: 120px; padding: 15px; background: #e0e7ff; border: 1px solid #c7d2fe; border-radius: 6px;">
                        <div style="font-size: 11px; color: #4f46e5; text-transform: uppercase;">Avg Utilization</div>
                        <div style="font-size: 22px; font-weight: bold; color: #4338ca;">{avg_utilization:.0f}%</div>
                    </div>
                </div>
    ''')

    # B. Weekly Employee Performance
    html_lines.append('''
                <h3 style="color: #334155; margin-top: 0; font-size: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 5px;">B. Weekly Employee Performance</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 30px;">
                    <thead>
                        <tr style="background-color: #f1f5f9; color: #475569; text-align: left;">
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Employee</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Capacity (hrs)</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Allocated (hrs)</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Completed</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Pending</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Blocked</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Utilization</th>
                        </tr>
                    </thead>
                    <tbody>
    ''')
    for e in emp_stats:
        util_color = "#166534" if 80 <= e['utilization'] <= 110 else ("#b45309" if e['utilization'] > 110 else "#991b1b")
        html_lines.append(f'''
                        <tr>
                            <td style="padding: 10px; border: 1px solid #e2e8f0; font-weight: bold; color: #1e293b;">{e['name']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{e['capacity']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{e['allocated']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{e['done']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{e['pending']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{e['blocked']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0; font-weight: bold; color: {util_color};">{e['utilization']:.0f}%</td>
                        </tr>
        ''')
    html_lines.append('''
                    </tbody>
                </table>
    ''')

    # C. Project-wise Performance
    html_lines.append('''
                <h3 style="color: #334155; margin-top: 0; font-size: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 5px;">C. Project-wise Performance</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 10px;">
                    <thead>
                        <tr style="background-color: #f1f5f9; color: #475569; text-align: left;">
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Project</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Employees</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Capacity</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Allocated</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Completed</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Pending</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Blocked</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Utilization</th>
                        </tr>
                    </thead>
                    <tbody>
    ''')
    for p_name, p_data in sorted(proj_stats.items(), key=lambda x: x[0]):
        util_color = "#166534" if 80 <= p_data['utilization'] <= 110 else ("#b45309" if p_data['utilization'] > 110 else "#991b1b")
        html_lines.append(f'''
                        <tr>
                            <td style="padding: 10px; border: 1px solid #e2e8f0; font-weight: bold; color: #1e293b;">{p_name}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{p_data['emp_count']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{p_data['capacity']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{p_data['allocated']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{p_data['completed']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{p_data['pending']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{p_data['blocked']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0; font-weight: bold; color: {util_color};">{p_data['utilization']:.0f}%</td>
                        </tr>
        ''')
    html_lines.append('''
                    </tbody>
                </table>
    ''')
    
    # D. AI Insights / Alerts
    insights = []
    
    # Calculate statuses for insights
    overloaded = sum(1 for e in emp_stats if e['utilization'] > 110)
    if overloaded > 0: insights.append(f"🔴 <b>{overloaded} employees</b> are above optimal utilization capacity (> 110%) and may face burnout.")
    
    underutilized = sum(1 for e in emp_stats if e['utilization'] < 70)
    if underutilized > 0: insights.append(f"🟠 <b>{underutilized} employees</b> are significantly underutilized (< 70%), indicating potential workload imbalance.")
    
    for p_name, p_data in proj_stats.items():
        assigned = p_data['completed'] + p_data['pending']
        if assigned > 0 and (p_data['blocked'] / assigned) > 0.2:
            insights.append(f"⚠️ <b>Project {p_name}</b> has a high blocked-task ratio (> 20%) and requires immediate attention.")
            
    if total_pending > 0:
        insights.append(f"ℹ️ A total of <b>{total_allocated:g} allocated hours</b> remain on <b>{total_pending} pending tasks</b> across the company.")
        
    html_lines.append('''
                <h3 style="color: #334155; margin-top: 30px; font-size: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 5px;">D. AI Insights & Alerts</h3>
                <div style="background-color: #f8fafc; border-left: 4px solid #4f46e5; padding: 15px; border-radius: 4px; margin-bottom: 10px;">
                    <ul style="margin: 0; padding-left: 20px; color: #1e293b; line-height: 1.6; font-size: 13px;">
    ''')
    
    for insight in insights:
        html_lines.append(f'<li style="margin-bottom: 5px;">{insight}</li>')
        
    if not insights:
        html_lines.append('<li style="margin-bottom: 5px; color: #64748b; font-style: italic;">No critical alerts or anomalies detected this week. Everything looks healthy!</li>')
        
    html_lines.append('''
                    </ul>
                </div>
                
                <p style="margin-top: 30px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 15px;">Automatically generated by Fanam PM Agent.</p>
            </div>
        </div>
    </body>
    </html>
    ''')
    
    body = "".join(html_lines)
    
    res = send_graph_email(subject, [test_email], body)
    if not res.get("ok"):
        raise HTTPException(status_code=500, detail=res.get("error", "Email send failed"))
        
    return {"status": "success", "message": f"Weekly report sent via Graph API to {test_email}"}

@router.post("/reports/trigger-monthly")
def trigger_monthly_report(db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    test_email = os.getenv("TEST_TEAMS_EMAIL", "test@fanamdigital.com")
    subject = "Fanam Project Tracker — Monthly Executive Report"
    
    org_id = _get_pm_org_id(current_user)
    
    from sqlalchemy.orm import selectinload
    employees = db.query(Employee).filter(*_get_base_employee_filter(current_user)).options(
        selectinload(Employee.user),
        selectinload(Employee.assigned_tasks).selectinload(Task.project)
    ).all()
    
    from datetime import datetime
    try:
        from dateutil import tz
        ist_tz = tz.gettz('Asia/Kolkata')
        now_ist = datetime.now(tz=ist_tz).strftime('%d-%b-%Y %H:%M IST')
    except ImportError:
        now_ist = datetime.utcnow().strftime('%d-%b-%Y %H:%M UTC')
    
    today = datetime.utcnow().date()
    start_of_month = today.replace(day=1).strftime("%Y-%m-%d")
    today_str = today.strftime("%Y-%m-%d")
    month_name = today.strftime("%B %Y")
    
    total_employees = len(employees)
    
    emp_stats = []
    proj_stats = {}
    
    for emp in employees:
        if not emp.user: continue
        
        raw_tasks = emp.assigned_tasks or []
        tasks = []
        for t in raw_tasks:
            if t.status == TaskStatus.completed:
                comp_date = str(t.completed_at)[:10] if getattr(t, 'completed_at', None) else (str(t.updated_at)[:10] if getattr(t, 'updated_at', None) else "")
                if comp_date >= start_of_month:
                    tasks.append(t)
            else:
                due = str(t.due_date)[:10] if getattr(t, 'due_date', None) else ""
                start = str(t.start_date)[:10] if getattr(t, 'start_date', None) else ""
                updated = str(t.updated_at)[:10] if getattr(t, 'updated_at', None) else ""
                created = str(t.created_at)[:10] if getattr(t, 'created_at', None) else ""
                
                is_relevant = False
                if t.status == TaskStatus.in_progress: is_relevant = True
                elif start and start <= today_str and (not due or due >= start_of_month): is_relevant = True
                elif due and start_of_month <= due <= today_str: is_relevant = True
                elif updated >= start_of_month or created >= start_of_month: is_relevant = True
                    
                if is_relevant:
                    tasks.append(t)
                    
        emp_completed = 0
        emp_pending = 0
        emp_blocked = 0
        emp_overdue = 0
        emp_allocated_hours = 0
        
        projects_set = set()
        
        for t in tasks:
            proj_name = t.project.name if t.project else "Unknown"
            projects_set.add(proj_name)
            
            if proj_name not in proj_stats:
                proj_stats[proj_name] = {'emps': set(), 'capacity': 0, 'allocated': 0, 'completed': 0, 'pending': 0, 'blocked': 0, 'overdue': 0}
            
            proj_stats[proj_name]['emps'].add(emp.user.full_name)
            
            if t.status == TaskStatus.completed:
                emp_completed += 1
                proj_stats[proj_name]['completed'] += 1
            else:
                hrs = float(t.estimated_hours or 0)
                if hrs <= 0:
                    hrs = 8.5
                emp_allocated_hours += hrs
                proj_stats[proj_name]['allocated'] += hrs
                emp_pending += 1
                proj_stats[proj_name]['pending'] += 1
                if t.status == TaskStatus.blocked:
                    emp_blocked += 1
                    proj_stats[proj_name]['blocked'] += 1
                if t.due_date and str(t.due_date) < today_str:
                    emp_overdue += 1
                    proj_stats[proj_name]['overdue'] += 1
        
        capacity = 204.0 # Standard 24 days * 8.5
        utilization = (emp_allocated_hours / capacity) * 100 if capacity > 0 else 0
        
        emp_stats.append({
            'name': emp.user.full_name or "Unknown",
            'designation': emp.designation or "-",
            'projects': ", ".join(projects_set)[:30],
            'capacity': capacity,
            'allocated': emp_allocated_hours,
            'completed': emp_completed,
            'pending': emp_pending,
            'blocked': emp_blocked,
            'utilization': utilization
        })
        
    for p_name, p_data in proj_stats.items():
        p_data['capacity'] = len(p_data['emps']) * 204.0
        p_data['utilization'] = (p_data['allocated'] / p_data['capacity']) * 100 if p_data['capacity'] > 0 else 0
        total_p_tasks = p_data['completed'] + p_data['pending']
        p_data['completion_pct'] = (p_data['completed'] / total_p_tasks) * 100 if total_p_tasks > 0 else 0
        
        health = "🟢"
        if p_data['completion_pct'] < 60 or (p_data['blocked'] / max(1, total_p_tasks)) > 0.2:
            health = "🔴"
        elif p_data['completion_pct'] < 80:
            health = "🟠"
        p_data['health'] = health

    total_capacity = total_employees * 204.0
    total_allocated = sum(e['allocated'] for e in emp_stats)
    total_completed = sum(e['completed'] for e in emp_stats)
    total_pending = sum(e['pending'] for e in emp_stats)
    total_blocked = sum(e['blocked'] for e in emp_stats)
    total_overdue = sum(p['overdue'] for p in proj_stats.values())
    avg_utilization = (total_allocated / total_capacity) * 100 if total_capacity > 0 else 0
    
    html_lines = []
    html_lines.append(f'''
    <html>
    <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; padding: 20px;">
        <div style="background-color: white; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; max-width: 1200px; margin: auto; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
            <div style="border-bottom: 2px solid #e2e8f0; padding: 20px 25px; background-color: #ffffff;">
                <h1 style="margin: 0; color: #1e1b4b; font-size: 24px;">{month_name} — Executive Resource & Delivery Summary</h1>
                <div style="color: #64748b; font-size: 14px; margin-top: 5px;">Generated on {now_ist} | {total_employees} employees | {len(proj_stats)} active projects</div>
            </div>
            <div style="padding: 25px;">
    ''')

    # A. Executive Summary
    html_lines.append(f'''
                <h3 style="color: #334155; margin-top: 0; font-size: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 5px;">A. Executive Summary</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 30px; max-width: 500px;">
                    <tr style="background-color: #f1f5f9; color: #475569; text-align: left;">
                        <th style="padding: 10px; border: 1px solid #e2e8f0;">KPI</th>
                        <th style="padding: 10px; border: 1px solid #e2e8f0;">Monthly Result</th>
                    </tr>
                    <tr><td style="padding: 10px; border: 1px solid #e2e8f0;">Total Capacity</td><td style="padding: 10px; border: 1px solid #e2e8f0;"><b>{total_capacity:g} hrs</b></td></tr>
                    <tr><td style="padding: 10px; border: 1px solid #e2e8f0;">Allocated Hours</td><td style="padding: 10px; border: 1px solid #e2e8f0;"><b>{total_allocated:g} hrs</b></td></tr>
                    <tr><td style="padding: 10px; border: 1px solid #e2e8f0;">Overall Utilization</td><td style="padding: 10px; border: 1px solid #e2e8f0; color: #4338ca;"><b>{avg_utilization:.1f}%</b></td></tr>
                    <tr><td style="padding: 10px; border: 1px solid #e2e8f0;">Tasks Completed</td><td style="padding: 10px; border: 1px solid #e2e8f0; color: #166534;"><b>{total_completed}</b></td></tr>
                    <tr><td style="padding: 10px; border: 1px solid #e2e8f0;">Tasks Pending</td><td style="padding: 10px; border: 1px solid #e2e8f0;"><b>{total_pending}</b></td></tr>
                    <tr><td style="padding: 10px; border: 1px solid #e2e8f0;">Overdue Tasks</td><td style="padding: 10px; border: 1px solid #e2e8f0; color: #991b1b;"><b>{total_overdue}</b></td></tr>
                    <tr><td style="padding: 10px; border: 1px solid #e2e8f0;">Blocked Tasks</td><td style="padding: 10px; border: 1px solid #e2e8f0; color: #b45309;"><b>{total_blocked}</b></td></tr>
                </table>
    ''')
    
    # B. Project Health
    html_lines.append('''
                <h3 style="color: #334155; margin-top: 0; font-size: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 5px;">B. Project Health</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 30px;">
                    <thead>
                        <tr style="background-color: #f1f5f9; color: #475569; text-align: left;">
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Project</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Employees</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Completion</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Utilization</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Overdue</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Blocked</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0; text-align: center;">Health</th>
                        </tr>
                    </thead>
                    <tbody>
    ''')
    for p_name, p_data in sorted(proj_stats.items(), key=lambda x: x[0]):
        html_lines.append(f'''
                        <tr>
                            <td style="padding: 10px; border: 1px solid #e2e8f0; font-weight: bold; color: #1e293b;">{p_name}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{len(p_data['emps'])}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{p_data['completion_pct']:.0f}%</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{p_data['utilization']:.0f}%</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0; color: #991b1b;">{p_data['overdue']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0; color: #b45309;">{p_data['blocked']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0; text-align: center; font-size: 16px;">{p_data['health']}</td>
                        </tr>
        ''')
    html_lines.append('</tbody></table>')
    
    # C. Employee Utilization Distribution
    over_cap = [e for e in emp_stats if e['utilization'] > 110]
    high_util = [e for e in emp_stats if 90 <= e['utilization'] <= 110]
    optimal_util = [e for e in emp_stats if 70 <= e['utilization'] < 90]
    under_util = [e for e in emp_stats if e['utilization'] < 70]
    
    html_lines.append(f'''
                <h3 style="color: #334155; margin-top: 0; font-size: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 5px;">C. Employee Utilization Distribution</h3>
                <div style="display: flex; gap: 15px; margin-bottom: 15px;">
                    <div style="flex: 1; padding: 15px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 6px;">
                        <div style="font-size: 12px; color: #991b1b; text-transform: uppercase;">Over Capacity (>110%)</div>
                        <div style="font-size: 24px; font-weight: bold; color: #7f1d1d;">{len(over_cap)}</div>
                    </div>
                    <div style="flex: 1; padding: 15px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px;">
                        <div style="font-size: 12px; color: #166534; text-transform: uppercase;">Highly Utilized (90-110%)</div>
                        <div style="font-size: 24px; font-weight: bold; color: #14532d;">{len(high_util)}</div>
                    </div>
                    <div style="flex: 1; padding: 15px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
                        <div style="font-size: 12px; color: #475569; text-transform: uppercase;">Optimal (70-90%)</div>
                        <div style="font-size: 24px; font-weight: bold; color: #1e293b;">{len(optimal_util)}</div>
                    </div>
                    <div style="flex: 1; padding: 15px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px;">
                        <div style="font-size: 12px; color: #92400e; text-transform: uppercase;">Under Utilized (<70%)</div>
                        <div style="font-size: 24px; font-weight: bold; color: #78350f;">{len(under_util)}</div>
                    </div>
                </div>
    ''')
    
    if under_util or over_cap:
        html_lines.append('<div style="margin-bottom: 30px; display: flex; gap: 20px; flex-wrap: wrap;">')
        
        if under_util:
            html_lines.append('<div style="flex: 1; min-width: 300px;">')
            html_lines.append('<h4 style="margin: 0 0 10px 0; color: #92400e;">🟠 Under-utilized Attention</h4>')
            html_lines.append('<table style="width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid #fde68a; background-color: #fffbeb;">')
            html_lines.append('<tr style="color: #92400e; background-color: #fef3c7; text-align: left;"><th style="padding: 8px; border: 1px solid #fde68a;">Employee</th><th style="padding: 8px; border: 1px solid #fde68a; text-align: center;">Utilization</th><th style="padding: 8px; border: 1px solid #fde68a; text-align: right;">Allocated</th><th style="padding: 8px; border: 1px solid #fde68a; text-align: right;">Capacity</th></tr>')
            for e in under_util: 
                html_lines.append(f"<tr><td style='padding: 8px; border: 1px solid #fde68a; font-weight: bold; color: #78350f;'>{e['name']}</td><td style='padding: 8px; border: 1px solid #fde68a; text-align: center; color: #92400e;'><b>{e['utilization']:.0f}%</b></td><td style='padding: 8px; border: 1px solid #fde68a; text-align: right; color: #92400e;'>{e['allocated']:g}</td><td style='padding: 8px; border: 1px solid #fde68a; text-align: right; color: #92400e;'>{e['capacity']:g}</td></tr>")
            html_lines.append('</table></div>')
            
        if over_cap:
            html_lines.append('<div style="flex: 1; min-width: 300px;">')
            html_lines.append('<h4 style="margin: 0 0 10px 0; color: #991b1b;">🔴 Over-capacity Attention</h4>')
            html_lines.append('<table style="width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid #fecaca; background-color: #fef2f2;">')
            html_lines.append('<tr style="color: #991b1b; background-color: #fee2e2; text-align: left;"><th style="padding: 8px; border: 1px solid #fecaca;">Employee</th><th style="padding: 8px; border: 1px solid #fecaca; text-align: center;">Utilization</th><th style="padding: 8px; border: 1px solid #fecaca; text-align: right;">Allocated</th><th style="padding: 8px; border: 1px solid #fecaca; text-align: right;">Capacity</th></tr>')
            for e in over_cap: 
                html_lines.append(f"<tr><td style='padding: 8px; border: 1px solid #fecaca; font-weight: bold; color: #7f1d1d;'>{e['name']}</td><td style='padding: 8px; border: 1px solid #fecaca; text-align: center; color: #991b1b;'><b>{e['utilization']:.0f}%</b></td><td style='padding: 8px; border: 1px solid #fecaca; text-align: right; color: #991b1b;'>{e['allocated']:g}</td><td style='padding: 8px; border: 1px solid #fecaca; text-align: right; color: #991b1b;'>{e['capacity']:g}</td></tr>")
            html_lines.append('</table></div>')
            
        html_lines.append('</div>')
        
    # D. Monthly Employee Summary
    html_lines.append('''
                <h3 style="color: #334155; margin-top: 0; font-size: 18px; border-bottom: 2px solid #cbd5e1; padding-bottom: 5px;">D. Monthly Employee Summary</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
                    <thead>
                        <tr style="background-color: #f1f5f9; color: #475569; text-align: left;">
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Employee</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Designation</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Projects</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Capacity</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Allocated</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Completed</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0;">Utilization</th>
                            <th style="padding: 10px; border: 1px solid #e2e8f0; text-align: center;">Status</th>
                        </tr>
                    </thead>
                    <tbody>
    ''')
    for e in emp_stats:
        status_dot = "🟢" if 70 <= e['utilization'] <= 110 else ("🟠" if e['utilization'] < 70 else "🔴")
        html_lines.append(f'''
                        <tr>
                            <td style="padding: 10px; border: 1px solid #e2e8f0; font-weight: bold; color: #1e293b;">{e['name']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{e['designation']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0; color: #64748b;">{e['projects']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{e['capacity']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{e['allocated']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0;">{e['completed']}</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0; font-weight: bold;">{e['utilization']:.0f}%</td>
                            <td style="padding: 10px; border: 1px solid #e2e8f0; text-align: center;">{status_dot}</td>
                        </tr>
        ''')
    html_lines.append('''
                    </tbody>
                </table>
                <p style="margin-top: 30px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 15px;">Automatically generated by Fanam PM Agent.</p>
            </div>
        </div>
    </body>
    </html>
    ''')
    
    body = "".join(html_lines)
    
    res = send_graph_email(subject, [test_email], body)
    if not res.get("ok"):
        raise HTTPException(status_code=500, detail=res.get("error", "Email send failed"))
        
    return {"status": "success", "message": f"Monthly report sent via Graph API to {test_email}"}


@router.get("/employee-evaluations")
def get_employee_evaluations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = _get_pm_org_id(current_user)
    today = datetime.utcnow().date()
    
    from sqlalchemy.orm import selectinload
    employees = db.query(Employee).filter(*_get_base_employee_filter(current_user)).options(
        selectinload(Employee.user),
        selectinload(Employee.department),
        selectinload(Employee.projects),
        selectinload(Employee.assigned_tasks).selectinload(Task.project)
    ).all()
    
    from dateutil.parser import parse
    
    project_completed_tasks_total = {}
    
    all_tasks = _get_base_task_query(db, current_user).all()
    for t in all_tasks:
        s = t.status.value.lower() if t.status else ""
        if 'complet' in s or 'done' in s or 'closed' in s or 'resolved' in s:
            if t.project_id not in project_completed_tasks_total:
                project_completed_tasks_total[t.project_id] = 0
            project_completed_tasks_total[t.project_id] += 1

    result = {}
    
    for emp in employees:
        if not emp.user: continue
        
        name = emp.user.full_name
        dept = emp.department.name if emp.department else "Department Not Assigned"
        role = emp.user.role.value if hasattr(emp.user.role, 'value') else str(emp.user.role)
        
        emp_stats = {
            "name": name,
            "department": dept,
            "role": role,
            "totalTasks": 0,
            "completedTasks": 0,
            "inProgressTasks": 0,
            "overdueTasks": 0,
            "yetToStartTasks": 0,
            "completionRate": 0,
            "onTimeDelivery": 0,
            "workload": 0,
            "projects": {}
        }
        
        for t in emp.assigned_tasks:
            if not t.project: continue
            
            p_id = t.project_id
            p_name = t.project.name
            
            emp_stats["totalTasks"] += 1
            emp_stats["workload"] += 1
            
            status = t.status.value.lower() if t.status else ""
            completed = 'complet' in status or 'done' in status or 'closed' in status or 'resolved' in status
            yet_to_start = 'yet to start' in status
            
            overdue = False
            if t.due_date and not completed:
                try:
                    eta = parse(t.due_date, dayfirst=False).date()
                    if eta < today: overdue = True
                except: pass
                
            if completed: emp_stats["completedTasks"] += 1
            elif overdue: emp_stats["overdueTasks"] += 1
            elif yet_to_start: emp_stats["yetToStartTasks"] += 1
            else: emp_stats["inProgressTasks"] += 1
            
            if p_id not in emp_stats["projects"]:
                emp_stats["projects"][p_id] = {
                    "id": p_id,
                    "name": p_name,
                    "totalTasks": 0,
                    "completedTasks": 0,
                    "inProgressTasks": 0,
                    "yetToStartTasks": 0,
                    "overdueTasks": 0,
                    "all_dates": [],
                    "active_tasks": 0
                }
                
            p_stats = emp_stats["projects"][p_id]
            p_stats["totalTasks"] += 1
            
            if completed: p_stats["completedTasks"] += 1
            elif overdue: p_stats["overdueTasks"] += 1
            elif yet_to_start: p_stats["yetToStartTasks"] += 1
            else: p_stats["inProgressTasks"] += 1
            
            if not completed:
                p_stats["active_tasks"] += 1
                
            if t.start_date:
                try: p_stats["all_dates"].append(parse(t.start_date, dayfirst=False).date())
                except: pass
                
            if t.due_date:
                try: p_stats["all_dates"].append(parse(t.due_date, dayfirst=False).date())
                except: pass
                
            if t.created_at:
                p_stats["all_dates"].append(t.created_at.date())
                
            if t.updated_at:
                p_stats["all_dates"].append(t.updated_at.date())
                
            if hasattr(t, 'completed_at') and t.completed_at:
                p_stats["all_dates"].append(t.completed_at.date())
                
        tot = emp_stats["totalTasks"]
        cmp = emp_stats["completedTasks"]
        emp_stats["completionRate"] = round((cmp / tot * 100)) if tot > 0 else 0
        on_time = cmp + emp_stats["inProgressTasks"] + emp_stats["yetToStartTasks"]
        emp_stats["onTimeDelivery"] = round((on_time / tot * 100)) if tot > 0 else 0
        
        active_project_ids = {proj.id for proj in emp.projects} if getattr(emp, "projects", None) else set()
        
        project_history = []
        for p_id, p in emp_stats["projects"].items():
            p_tot = p["totalTasks"]
            p_cmp = p["completedTasks"]
            
            p_comp_rate = round((p_cmp / p_tot * 100)) if p_tot > 0 else 0
            
            total_proj_completed = project_completed_tasks_total.get(p_id, 0)
            contrib_pct = round((p_cmp / total_proj_completed * 100), 2) if total_proj_completed > 0 else 0.0
            
            assigned_from = min(p["all_dates"]).isoformat() if p["all_dates"] else None
            
            if p_id in active_project_ids:
                status = "Active"
                assigned_until = None
            else:
                status = "Released"
                assigned_until = max(p["all_dates"]).isoformat() if p["all_dates"] else None
                
            project_history.append({
                "id": p_id,
                "name": p["name"],
                "totalTasks": p_tot,
                "completedTasks": p_cmp,
                "inProgressTasks": p["inProgressTasks"],
                "yetToStartTasks": p["yetToStartTasks"],
                "overdueTasks": p["overdueTasks"],
                "completionRate": p_comp_rate,
                "assignedFrom": assigned_from,
                "assignedUntil": assigned_until,
                "status": status,
                "contributionPercentage": contrib_pct
            })
            
        del emp_stats["projects"]
        emp_stats["project_history"] = project_history
        result[name] = emp_stats
        
    return {"employees": result}
