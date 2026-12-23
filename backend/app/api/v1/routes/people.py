"""
People module routes.

Provides rich employee profile data: summary metrics, tasks,
projects, teams, activity, status management (suspend/activate/deactivate).
"""
from typing import List, Optional
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, and_, or_

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.models import (
    Employee, User, Task, Project, Team, Department,
    TaskStatus, Priority, EmploymentStatus, project_members, team_members
)
from app.schemas.schemas import (
    EmployeeRead, TaskRead, ProjectRead, TeamRead,
)
from app.models.notification import Notification, NotificationType
from app.api.v1.routes.organization import _build_employee_read
from app.api.v1.routes.projects import enrich_task, enrich_project, enrich_tasks_batch, TASK_READ_LOAD_OPTIONS, _create_notification

router = APIRouter(prefix="/employees", tags=["people"])


# ── Helpers ───────────────────────────────────────────────

def _require_employee(emp_id: int, db: Session) -> Employee:
    emp = db.query(Employee).filter(Employee.id == emp_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")
    return emp


def _today() -> str:
    return datetime.utcnow().strftime("%Y-%m-%d")


# ── Employee summary / profile ─────────────────────────────

@router.get("/learning-interns", response_model=List[EmployeeRead])
def get_learning_interns(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user)
):
    """Fetch all employees on the learning intern track."""
    interns = db.query(Employee).filter(Employee.employee_type.in_(["Learning Intern", "Hybrid Intern"])).all()
    return [_build_employee_read(emp, db) for emp in interns]


@router.get("", response_model=List[EmployeeRead])
def get_all_employees(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    """Fetch all employees in the current user's organization."""
    if not current_user.employee:
        raise HTTPException(status_code=400, detail="User is not an employee")
    org_id = current_user.employee.organization_id
    emps = db.query(Employee).filter(Employee.organization_id == org_id).all()
    return [_build_employee_read(emp, db) for emp in emps]


@router.get("/{emp_id}", response_model=EmployeeRead)
def get_employee_profile(
    emp_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    emp = _require_employee(emp_id, db)
    return _build_employee_read(emp, db)


# ── Employee tasks ─────────────────────────────────────────

@router.get("/{emp_id}/tasks", response_model=List[TaskRead])
def get_employee_tasks(
    emp_id: int,
    status: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    project_id: Optional[int] = Query(None),
    overdue_only: bool = Query(False),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    emp = _require_employee(emp_id, db)
    today = _today()

    query = db.query(Task).filter(
        Task.assignees.any(Employee.id == emp.id),
        Task.parent_task_id.is_(None),
    )

    if status:
        query = query.filter(Task.status == status)
    if priority:
        query = query.filter(Task.priority == priority)
    if project_id:
        query = query.filter(Task.project_id == project_id)
    if overdue_only:
        query = query.filter(
            Task.due_date.isnot(None),
            Task.due_date < today,
            Task.status.notin_(["completed", "cancelled"]),
        )

    tasks = query.options(*TASK_READ_LOAD_OPTIONS).order_by(Task.due_date.asc().nulls_last(), Task.created_at.desc()).all()
    return enrich_tasks_batch(tasks, db)


@router.post("/{emp_id}/tasks", response_model=TaskRead, status_code=201)
def assign_employee_task(
    emp_id: int,
    payload: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    emp = _require_employee(emp_id, db)

    # Permission check: Managers, HRs, Team Leads, Admins, or assigning to oneself
    user_role = (current_user.role.value if hasattr(current_user.role, 'value') else str(current_user.role)).lower()
    is_self = current_user.employee and current_user.employee.id == emp.id
    is_official = user_role in ["admin", "super_admin", "manager", "hr", "pmo", "team_lead"]

    if not (is_self or is_official):
        raise HTTPException(status_code=403, detail="You do not have permission to assign tasks to this employee")

    title = (payload.get("title") or "").strip()
    if not title:
        raise HTTPException(status_code=400, detail="Task title is required")

    project_id = payload.get("project_id")
    if project_id:
        proj = db.query(Project).filter(Project.id == project_id).first()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")

    status = payload.get("status", "not_started")
    priority = payload.get("priority", "medium")

    now = datetime.utcnow()
    task = Task(
        title=title,
        description=payload.get("description"),
        project_id=project_id,
        status=TaskStatus(status) if status in TaskStatus.__members__.values() else TaskStatus.not_started,
        priority=Priority(priority) if priority in Priority.__members__.values() else Priority.medium,
        assignee_id=emp.id,
        primary_owner=emp.full_name,
        primary_role=emp.designation,
        start_date=payload.get("start_date") or now.strftime("%Y-%m-%d"),
        due_date=payload.get("due_date") or payload.get("start_date") or now.strftime("%Y-%m-%d"),
        estimated_hours=payload.get("estimated_hours"),
        created_by_id=current_user.id,
        created_at=now,
        updated_at=now,
    )
    task.assignees.append(emp)

    # Additional assignees if specified
    extra_assignee_ids = payload.get("assignee_ids", [])
    for extra_id in extra_assignee_ids:
        if extra_id != emp.id:
            extra_emp = db.query(Employee).filter(Employee.id == extra_id).first()
            if extra_emp:
                task.assignees.append(extra_emp)

    db.add(task)
    db.commit()
    db.refresh(task)

    # Dispatch notification to assigned employee(s)
    assigner_name = current_user.full_name or current_user.email or "A manager"
    for assigned_emp in task.assignees:
        if assigned_emp.user_id and assigned_emp.user_id != current_user.id:
            _create_notification(
                db=db,
                user_id=assigned_emp.user_id,
                title="New Task Assigned",
                message=f'"{task.title}" was assigned to you by {assigner_name}.',
                notif_type=NotificationType.task_assigned,
                related_entity_id=task.id,
                related_entity_type="task"
            )

    return enrich_task(task, db)


# ── Employee projects ──────────────────────────────────────

@router.get("/{emp_id}/projects", response_model=List[ProjectRead])
def get_employee_projects(
    emp_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    emp = _require_employee(emp_id, db)
    return [enrich_project(p, db) for p in emp.projects]


# ── Employee teams ─────────────────────────────────────────

@router.get("/{emp_id}/teams")
def get_employee_teams(
    emp_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    emp = _require_employee(emp_id, db)
    result = []
    for team in emp.teams:
        members_list = []
        for m in team.members:
            members_list.append({
                "id": m.id,
                "full_name": m.user.full_name if m.user else "—",
                "email": m.user.email if m.user else None,
                "designation": m.designation,
                "avatar_url": m.avatar_url,
                "status": m.status.value if hasattr(m.status, "value") else str(m.status),
            })
        lead = None
        if team.lead_id:
            lead_emp = db.query(Employee).filter(Employee.id == team.lead_id).first()
            if lead_emp and lead_emp.user:
                lead = {"id": lead_emp.id, "full_name": lead_emp.user.full_name}
        result.append({
            "id": team.id,
            "name": team.name,
            "description": team.description,
            "organization_id": team.organization_id,
            "department_id": team.department_id,
            "member_count": len(members_list),
            "members": members_list,
            "lead": lead,
            "created_at": team.created_at.isoformat() if team.created_at else None,
        })
    return result


# ── Employee direct reports ────────────────────────────────

@router.get("/{emp_id}/direct-reports")
def get_direct_reports(
    emp_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    reports = db.query(Employee).filter(Employee.reporting_manager_id == emp_id).all()
    return [_build_employee_read(r, db) for r in reports]


# ── Employee activity ──────────────────────────────────────

@router.get("/{emp_id}/activity")
def get_employee_activity(
    emp_id: int,
    limit: int = Query(30, le=100),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    """
    Returns recent task-level activity for the employee.
    Pulls from task_activity where actor maps to this employee's user.
    """
    from app.models.models import TaskActivity

    emp = _require_employee(emp_id, db)
    if not emp.user:
        return []

    entries = (
        db.query(TaskActivity)
        .filter(TaskActivity.actor_id == emp.user_id)
        .order_by(TaskActivity.created_at.desc())
        .limit(limit)
        .all()
    )

    result = []
    for entry in entries:
        task = db.query(Task).filter(Task.id == entry.task_id).first()
        project_name = task.project.name if task and task.project else None
        result.append({
            "id": entry.id,
            "task_id": entry.task_id,
            "task_title": task.title if task else None,
            "project_name": project_name,
            "event_type": entry.event_type,
            "description": entry.description,
            "payload": entry.payload,
            "created_at": entry.created_at.isoformat(),
        })
    return result


# ── Status management ─────────────────────────────────────

@router.post("/{emp_id}/suspend", response_model=EmployeeRead)
def suspend_employee(
    emp_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    if current_user.role not in ("admin", "super_admin", "manager"):
        raise HTTPException(status_code=403, detail="Not authorized to suspend employees")
    emp = _require_employee(emp_id, db)
    emp.status = EmploymentStatus.terminated  # using 'terminated' as suspended
    # Deactivate user login
    if emp.user:
        emp.user.is_active = False
    db.commit()
    db.refresh(emp)
    return _build_employee_read(emp, db)


@router.post("/{emp_id}/activate", response_model=EmployeeRead)
def activate_employee(
    emp_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    if current_user.role not in ("admin", "super_admin", "manager"):
        raise HTTPException(status_code=403, detail="Not authorized to activate employees")
    emp = _require_employee(emp_id, db)
    emp.status = EmploymentStatus.active
    if emp.user:
        emp.user.is_active = True
    db.commit()
    db.refresh(emp)
    return _build_employee_read(emp, db)


@router.post("/{emp_id}/deactivate", response_model=EmployeeRead)
def deactivate_employee(
    emp_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    if current_user.role not in ("admin", "super_admin"):
        raise HTTPException(status_code=403, detail="Not authorized to deactivate employees")
    emp = _require_employee(emp_id, db)
    emp.status = EmploymentStatus.terminated
    if emp.user:
        emp.user.is_active = False
    db.commit()
    db.refresh(emp)
    return _build_employee_read(emp, db)


@router.put("/{emp_id}/promote-track", response_model=EmployeeRead)
def promote_intern(
    emp_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    role_val = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role
    if role_val not in ("admin", "super_admin", "manager", "team_lead"):
        raise HTTPException(status_code=403, detail="Not authorized to promote interns")
        
    emp = _require_employee(emp_id, db)
    if emp.employee_type != "Learning Intern":
        raise HTTPException(status_code=400, detail="Employee is not in the Learning track")
        
    emp.employee_type = "Project Intern"
    db.commit()
    db.refresh(emp)
    return _build_employee_read(emp, db)


# ── PATCH employee info ────────────────────────────────────

@router.patch("/{emp_id}", response_model=EmployeeRead)
def update_employee(
    emp_id: int,
    payload: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    emp = _require_employee(emp_id, db)

    # Fields on Employee model
    emp_fields = {"designation", "phone", "location", "department_id",
                  "employee_code", "date_joined", "reporting_manager_id", "avatar_url",
                  "employee_type", "dob", "blood_group", "personal_email",
                  "emergency_contact", "permanent_address", "branch"}
    # Fields on User model (name changes)
    user_fields = {"full_name"}

    for key, value in payload.items():
        if key in emp_fields:
            setattr(emp, key, value)
        elif key in user_fields and emp.user:
            setattr(emp.user, key, value)

    db.commit()
    db.refresh(emp)
    return _build_employee_read(emp, db)


# ── Transfer work ─────────────────────────────────────────

@router.post("/{emp_id}/transfer-work")
def transfer_work(
    emp_id: int,
    payload: dict,  # { "to_employee_id": int }
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    if current_user.role not in ("admin", "super_admin", "manager"):
        raise HTTPException(status_code=403, detail="Not authorized")

    from_emp = _require_employee(emp_id, db)
    to_emp_id = payload.get("to_employee_id")
    if not to_emp_id:
        raise HTTPException(status_code=400, detail="to_employee_id required")

    to_emp = _require_employee(to_emp_id, db)

    # Transfer active tasks
    active_tasks = db.query(Task).filter(
        Task.assignees.any(Employee.id == from_emp.id),
        Task.status.notin_(["completed", "cancelled"]),
    ).all()

    for task in active_tasks:
        if from_emp in task.assignees:
            task.assignees.remove(from_emp)
        if to_emp not in task.assignees:
            task.assignees.append(to_emp)
        # Update legacy id if needed
        if task.assignees:
            task.assignee_id = task.assignees[0].id
        else:
            task.assignee_id = None

    db.commit()
    return {"transferred": len(active_tasks), "to_employee_id": to_emp_id}
