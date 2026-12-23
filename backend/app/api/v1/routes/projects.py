from typing import List, Optional, Dict, Any
from datetime import datetime, date
from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload, selectinload
from sqlalchemy import func, or_

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.notification import Notification, NotificationType
from app.models.models import (
    Project, Task, Employee, User, project_members, TaskComment, TaskActivity,
    Milestone, TaskDependency, Bug
)
from app.schemas.schemas import (
    ProjectCreate, ProjectUpdate, ProjectRead,
    TaskCreate, TaskUpdate, TaskRead,
    TaskCommentCreate, TaskCommentUpdate, TaskCommentRead,
    TaskActivityRead, MilestoneCreate, MilestoneUpdate, MilestoneRead,
    TaskDependencyCreate, TaskDependencyRead, TaskScheduleUpdate
)
from app.services.scheduling_service import (
    build_task_read_model, build_milestone_read_model,
    validate_no_dependency_cycle, compute_project_schedule_health,
    compute_task_eta_and_schedule_in_memory
)
from app.services.teams_client import send_teams_message
from app.services.auth_teams import get_graph_token

router = APIRouter(tags=["projects"])


def _create_notification(db, user_id, title, message, notif_type, related_entity_id=None, related_entity_type=None):
    try:
        notif = Notification(
            user_id=user_id,
            title=title,
            message=message,
            type=notif_type,
            related_entity_id=related_entity_id,
            related_entity_type=related_entity_type
        )
        db.add(notif)
        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Failed to create notification: {e}")

def get_excel_sheets_sync():
    """Helper to get sheet names from the SharePoint cache. (DISABLED)"""
    return []


def get_sharepoint_tasks_for_project(project_name: str, project_id: int) -> List[TaskRead]:
    """(DISABLED) Stop pulling SP tasks."""
    return []
# ── Helpers ───────────────────────────────────────────────

def get_all_sharepoint_task_counts():
    """(DISABLED)"""
    return {}


def enrich_project(project: Project, db: Session, sp_counts: dict = None, pre_task_count: int = None, pre_completed_count: int = None) -> ProjectRead:
    if pre_task_count is not None and pre_completed_count is not None:
        task_count = pre_task_count
        completed = pre_completed_count
    else:
        task_count = db.query(func.count(Task.id)).filter(Task.project_id == project.id).scalar() or 0
        completed = db.query(func.count(Task.id)).filter(
            Task.project_id == project.id,
            Task.status == "completed"
        ).scalar() or 0

    data = ProjectRead.model_validate(project)
    data.task_count = task_count
    data.completed_task_count = completed
    return data


TASK_READ_LOAD_OPTIONS = [
    selectinload(Task.assignee).selectinload(Employee.user),
    selectinload(Task.assignees).selectinload(Employee.user),
    selectinload(Task.comments),
    selectinload(Task.subtasks),
    joinedload(Task.milestone),
    joinedload(Task.project).joinedload(Project.manager),
]


def enrich_tasks_batch(tasks: List[Task], db: Session) -> List[TaskRead]:
    """Batch-enrich tasks with 0 N+1 queries using in-memory dependency and schedule resolution."""
    if not tasks:
        return []

    today_str = date.today().strftime("%Y-%m-%d")
    task_ids = [t.id for t in tasks]
    task_map = {t.id: t for t in tasks}

    all_deps = db.query(TaskDependency).filter(
        or_(
            TaskDependency.target_task_id.in_(task_ids),
            TaskDependency.source_task_id.in_(task_ids)
        )
    ).all() if task_ids else []

    blocked_by_map: Dict[int, List[int]] = defaultdict(list)
    blocking_map: Dict[int, List[int]] = defaultdict(list)
    for dep in all_deps:
        blocked_by_map[dep.target_task_id].append(dep.source_task_id)
        blocking_map[dep.source_task_id].append(dep.target_task_id)

    missing_src_ids = {
        src_id
        for src_list in blocked_by_map.values()
        for src_id in src_list
        if src_id not in task_map
    }
    if missing_src_ids:
        missing_tasks = db.query(Task).filter(Task.id.in_(missing_src_ids)).all()
        for mt in missing_tasks:
            task_map[mt.id] = mt

    return [
        build_task_read_model(
            t,
            db,
            sched=compute_task_eta_and_schedule_in_memory(
                t, blocked_by_map, blocking_map, task_map, today_str
            )
        )
        for t in tasks
    ]


def enrich_task(task: Task, db: Session) -> TaskRead:
    return enrich_tasks_batch([task], db)[0]


def check_project_access(project: Project, current_user: User):
    """Enforce that Team Leads can only access projects they manage."""
    if current_user.role == "team_lead":
        if not current_user.employee or project.manager_id != current_user.employee.id:
            raise HTTPException(status_code=403, detail="Access denied: You are not the assigned team lead for this project.")



def log_activity(
    db: Session,
    task_id: int,
    actor_id: int,
    event_type: str,
    description: str,
    payload: Optional[dict] = None,
):
    """Append a task activity record."""
    entry = TaskActivity(
        task_id=task_id,
        actor_id=actor_id,
        event_type=event_type,
        description=description,
        payload=payload,
    )
    db.add(entry)


# ── Projects ──────────────────────────────────────────────

@router.get("/organizations/{org_id}/projects", response_model=List[ProjectRead])
def list_projects(org_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    # Sync SharePoint sheets as projects dynamically
    sheet_names = get_excel_sheets_sync()
    if sheet_names:
        existing_projects = db.query(Project.name).filter(Project.organization_id == org_id).all()
        existing_names = {p[0].lower() for p in existing_projects}
        
        for sheet_name in sheet_names:
            if sheet_name.lower() not in existing_names:
                # Auto-create project
                new_proj = Project(
                    name=sheet_name,
                    description=f"Auto-synced from SharePoint sheet '{sheet_name}'",
                    organization_id=org_id,
                    status="planning",
                    priority="medium",
                    work_mode="standard",
                    created_by_id=current_user.id
                )
                db.add(new_proj)
        db.commit()

    query = db.query(Project).filter(Project.organization_id == org_id)
    
    if current_user.role == "team_lead":
        if not current_user.employee:
            return []
        from sqlalchemy import or_
        query = query.filter(
            or_(
                Project.manager_id == current_user.employee.id,
                Project.created_by_id == current_user.id
            )
        )
        
    projects = query.order_by(Project.created_at.desc()).all()
    project_ids = [p.id for p in projects]
    
    from sqlalchemy import case
    stats = []
    if project_ids:
        stats = db.query(
            Task.project_id,
            func.count(Task.id).label("total"),
            func.sum(case((Task.status == "completed", 1), else_=0)).label("completed")
        ).filter(Task.project_id.in_(project_ids)).group_by(Task.project_id).all()
    
    stats_map = {row.project_id: {"total": row.total, "completed": row.completed or 0} for row in stats}
    
    return [
        enrich_project(
            p, db, sp_counts=None, 
            pre_task_count=stats_map.get(p.id, {}).get("total", 0),
            pre_completed_count=stats_map.get(p.id, {}).get("completed", 0)
        ) 
        for p in projects
    ]


@router.post("/projects", response_model=ProjectRead, status_code=201)
def create_project(
    payload: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    member_ids = payload.member_ids or []
    data = payload.model_dump(exclude={"member_ids"})

    # Check for case-insensitive duplicate project names
    existing_project = db.query(Project).filter(
        Project.organization_id == data.get("organization_id"),
        func.lower(Project.name) == func.lower(data["name"])
    ).first()
    if existing_project:
        raise HTTPException(status_code=400, detail="A project with this name already exists")

    project = Project(**data, created_by_id=current_user.id)
    db.add(project)
    db.flush()
    if member_ids:
        employees = db.query(Employee).filter(Employee.id.in_(member_ids)).all()
        project.members.extend(employees)
    db.commit()
    db.refresh(project)
    return enrich_project(project, db)


@router.get("/projects/{project_id}", response_model=ProjectRead)
def get_project(project_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    check_project_access(project, current_user)
    return enrich_project(project, db)


@router.patch("/projects/{project_id}", response_model=ProjectRead)
def update_project(
    project_id: int,
    payload: ProjectUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    check_project_access(project, current_user)
    
    payload_data = payload.model_dump(exclude_unset=True)
    
    if "name" in payload_data:
        existing = db.query(Project).filter(
            Project.organization_id == project.organization_id,
            Project.id != project_id,
            func.lower(Project.name) == func.lower(payload_data["name"])
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="A project with this name already exists")

    for field, value in payload_data.items():
        setattr(project, field, value)
    db.commit()
    db.refresh(project)
    return enrich_project(project, db)


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(project_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    check_project_access(project, current_user)
    db.delete(project)
    db.commit()


# ── Tasks ─────────────────────────────────────────────────

@router.get("/organizations/{org_id}/all-tasks", response_model=List[TaskRead])
def list_organization_tasks(
    org_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    query = db.query(Task).join(Project).filter(
        Project.organization_id == org_id,
        Task.parent_task_id == None
    ).options(*TASK_READ_LOAD_OPTIONS)

    role_val = getattr(current_user.role, 'value', current_user.role)
    if role_val == "employee" and current_user.employee:
        emp_id = current_user.employee.id
        query = query.filter(
            or_(
                Task.assignees.any(Employee.id == emp_id),
                Task.assignee_id == emp_id,
                Task.created_by_id == current_user.id
            )
        )
    tasks = query.order_by(Task.project_id, Task.position, Task.created_at).all()
    return enrich_tasks_batch(tasks, db)


@router.get("/projects/{project_id}/tasks", response_model=List[TaskRead])
def list_tasks(
    project_id: int,
    status: Optional[str] = Query(None),
    assignee_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    check_project_access(project, current_user)
    
    query = db.query(Task).filter(
        Task.project_id == project_id,
        Task.parent_task_id == None
    ).options(*TASK_READ_LOAD_OPTIONS)
    
    role_val = getattr(current_user.role, 'value', current_user.role)
    if role_val == "employee" and current_user.employee:
        emp_id = current_user.employee.id
        if project.manager_id != emp_id:
            query = query.filter(
                or_(
                    Task.assignees.any(Employee.id == emp_id),
                    Task.assignee_id == emp_id,
                    Task.created_by_id == current_user.id
                )
            )

    if status:
        query = query.filter(Task.status == status)
    if assignee_id:
        query = query.filter(Task.assignees.any(Employee.id == assignee_id))
    tasks = query.order_by(
        Task.start_date.desc().nulls_last(),
        Task.due_date.desc().nulls_last(),
        Task.created_at.desc(),
        Task.id.desc(),
    ).all()
    
    db_tasks = enrich_tasks_batch(tasks, db)
    sp_tasks = get_sharepoint_tasks_for_project(project.name, project.id)
    
    # Filter SP tasks if status/assignee filter is applied (basic filter)
    if status:
        sp_tasks = [t for t in sp_tasks if t.status.value == status or t.status == status]
    if assignee_id:
        # SharePoint tasks don't have DB assignee_ids natively mapped yet
        sp_tasks = []
        
    return db_tasks + sp_tasks

@router.post("/projects/{project_id}/tasks", response_model=TaskRead, status_code=201)
def create_task(
    project_id: int,
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    check_project_access(project, current_user)

    # Validate assignees if provided
    assignees_list = []
    if payload.assignee_ids:
        assignees_list = db.query(Employee).filter(
            Employee.id.in_(payload.assignee_ids),
            Employee.organization_id == project.organization_id
        ).all()
        if len(assignees_list) != len(set(payload.assignee_ids)):
            raise HTTPException(status_code=400, detail="One or more assignees do not belong to this organization or are invalid")
    elif payload.assignee_id:
        # Fallback for old clients
        emp = db.query(Employee).filter(
            Employee.id == payload.assignee_id,
            Employee.organization_id == project.organization_id
        ).first()
        if not emp:
            raise HTTPException(status_code=400, detail="Assignee does not belong to this organization")
        assignees_list = [emp]

    data = payload.model_dump(exclude={"assignee_ids"})
    data["project_id"] = project_id
    data["created_by_id"] = current_user.id

    max_pos = db.query(func.max(Task.position)).filter(
        Task.project_id == project_id,
        Task.status == data.get("status", "not_started")
    ).scalar() or 0
    data["position"] = max_pos + 1


    task = Task(**data)
    if assignees_list:
        task.assignees.extend(assignees_list)
        task.assignee_id = assignees_list[0].id # fallback primary
        
    db.add(task)
    db.flush()

    # Log creation activity
    log_activity(
        db, task.id, current_user.id,
        "created", f"Created task \"{task.title}\""
    )

    # Log assignment if provided
    if assignees_list:
        names = [emp.user.full_name for emp in assignees_list if emp.user]
        log_activity(
            db, task.id, current_user.id,
            "assigned", f"Assigned to {', '.join(names)}",
            {"assignee_ids": [emp.id for emp in assignees_list]}
        )

    db.commit()
    db.refresh(task)
    
    if assignees_list:
        for emp in assignees_list:
            if emp.user_id and emp.user_id != current_user.id:
                _create_notification(
                    db, 
                    emp.user_id, 
                    "New Task Assigned", 
                    f'"{task.title}" was assigned to you by {current_user.full_name}', 
                    NotificationType.task_assigned, 
                    task.id, 
                    "task"
                )

    return enrich_task(task, db)


@router.get("/tasks/{task_id}", response_model=TaskRead)
def get_task(task_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    check_project_access(task.project, current_user)
    return enrich_task(task, db)


@router.patch("/tasks/{task_id}", response_model=TaskRead)
def update_task(
    task_id: int,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    check_project_access(task.project, current_user)

    updates = payload.model_dump(exclude_unset=True)

    # ── Check for QA Analysis locks (Active Bugs) ────────────
    if task.status == "qa_analysis" and updates.get("status") and updates["status"] != "qa_analysis":
        active_bugs = db.query(Bug).filter(
            Bug.task_id == task_id,
            Bug.status.notin_(["closed", "qa_verified"])
        ).count()
        if active_bugs > 0:
            raise HTTPException(status_code=403, detail="Task is locked in Q/A Analysis. You must resolve and verify all attached bugs before it can be moved.")

    # ── Check for rework reopen (DONE -> TODO/IN_PROGRESS/ETC) ─────────────
    if "status" in updates and task.status == "completed" and updates["status"] != "completed":
        is_project_manager = current_user.employee and task.project.manager_id == current_user.employee.id
        if current_user.role not in ["team_lead", "manager", "admin", "super_admin"] and not is_project_manager:
            raise HTTPException(status_code=403, detail="You cannot reopen this task. Please contact your TL to perform this action.")
        
        if not payload.reopen_reason or not payload.reopen_reason.strip():
            raise HTTPException(status_code=400, detail="A comment is required when reopening a completed task.")
        
        updates["rework_count"] = task.rework_count + 1
        updates["is_reopened"] = True
        updates["reopened_at"] = datetime.utcnow()
        updates["reopened_by"] = current_user.id
        
        log_activity(
            db, task_id, current_user.id,
            "TASK_REOPENED",
            f"Reopened task: {payload.reopen_reason}",
            {
                "from_status": "completed",
                "to_status": updates["status"],
                "comment": payload.reopen_reason,
            }
        )
        
        # Send Teams message to assignees about the rework
        try:
            token = get_graph_token()
        except Exception:
            token = None

        if token:
            reopener_name = current_user.full_name or current_user.email
            reopen_html = f"""
            <html><body style="font-family:Segoe UI,Arial,sans-serif;max-width:700px;color:#333;">
              <h3 style="color:#e53e3e;">🔄 Task Reopened for Rework</h3>
              <p>Hi, your task has been reopened by <b>{reopener_name}</b>.</p>
              <div style="border-left:4px solid #e53e3e;padding:10px 16px;margin:12px 0;background:#fafafa;border-radius:4px;">
                <table style="font-size:14px;border-collapse:collapse;">
                  <tr><td style='padding:4px 8px;color:#555;'>Task</td><td style='padding:4px 8px;font-weight:bold;'>{task.title}</td></tr>
                  <tr><td style='padding:4px 8px;color:#555;'>Project</td><td style='padding:4px 8px;'>{task.project.name if task.project else '—'}</td></tr>
                  <tr><td style='padding:4px 8px;color:#555;'>Reason</td><td style='padding:4px 8px;color:#e53e3e;font-weight:bold;'>{payload.reopen_reason}</td></tr>
                  <tr><td style='padding:4px 8px;color:#555;'>New Status</td><td style='padding:4px 8px;'>{updates['status']}</td></tr>
                </table>
              </div>
              <p style="font-size:13px;">Please review the feedback and resume work on this task.</p>
              <hr style="margin:24px 0;border:none;border-top:1px solid #ddd;">
              <p style="font-size:12px;color:#888;">This is an automated notification from the PM Agent.</p>
            </body></html>
            """
            # Collect unique assignee emails (many-to-many + legacy assignee_id)
            notified_emails: set = set()
            if task.assignees:
                for assignee in task.assignees:
                    if assignee.user and assignee.user.email:
                        notified_emails.add(assignee.user.email.lower())
            if task.assignee_id and task.assignee and task.assignee.user and task.assignee.user.email:
                notified_emails.add(task.assignee.user.email.lower())

            for email in notified_emails:
                try:
                    send_teams_message(token, email, reopen_html)
                except Exception as e:
                    print(f"Failed to send reopen Teams message to {email}: {e}")
        
    # If a reopened task reaches DONE again, clear the active flag
    if "status" in updates and updates["status"] == "completed" and getattr(task, "is_reopened", False):
        updates["is_reopened"] = False

    # ── Status change with completed_at lifecycle ──────────
    if "status" in updates and updates["status"] != task.status:
        old_status = task.status
        new_status = updates["status"]

        # Map statuses to human labels
        STATUS_LABELS = {
            "not_started": "To Do", "in_progress": "In Progress",
            "in_review": "In Review", "qa_analysis": "Q/A Analysis",
            "blocked": "Blocked", "completed": "Done", "cancelled": "Cancelled",
        }

        # Avoid duplicate log if we already logged TASK_REOPENED
        if not (old_status == "completed" and new_status == "not_started"):
            log_activity(
                db, task_id, current_user.id,
                "status_changed",
                f"Changed status from {STATUS_LABELS.get(old_status, old_status)} to {STATUS_LABELS.get(new_status, new_status)}",
                {"from": old_status, "to": new_status}
            )

        # Set/clear completed_at
        if new_status == "completed" and task.completed_at is None:
            updates["completed_at"] = datetime.utcnow()
            log_activity(db, task_id, current_user.id, "completed", f"Completed task \"{task.title}\"")
        elif new_status != "completed" and task.completed_at is not None:
            updates["completed_at"] = None
            log_activity(db, task_id, current_user.id, "reopened", f"Reopened task \"{task.title}\"")

    # ── Priority change ────────────────────────────────────
    if "priority" in updates and updates["priority"] != task.priority:
        PRIORITY_LABELS = {"low": "Low", "medium": "Medium", "high": "High", "critical": "Critical"}
        log_activity(
            db, task_id, current_user.id,
            "priority_changed",
            f"Changed priority from {PRIORITY_LABELS.get(task.priority, task.priority)} to {PRIORITY_LABELS.get(updates['priority'], updates['priority'])}",
            {"from": task.priority, "to": updates["priority"]}
        )

    # ── Assignee change ────────────────────────────────────
    if "assignee_ids" in updates and updates["assignee_ids"] is not None:
        new_ids = updates["assignee_ids"]
        current_ids = [a.id for a in task.assignees]
        if set(new_ids) != set(current_ids):
            new_emps = db.query(Employee).filter(Employee.id.in_(new_ids)).all() if new_ids else []
            task.assignees.clear()
            task.assignees.extend(new_emps)
            if new_emps:
                task.assignee_id = new_emps[0].id
            else:
                task.assignee_id = None
            
            names = [emp.user.full_name for emp in new_emps if emp.user]
            names_str = ", ".join(names) if names else "Unassigned"
            log_activity(
                db, task_id, current_user.id,
                "assigned",
                f"Assigned to {names_str}",
                {"assignee_ids": new_ids}
            )
        del updates["assignee_ids"]
    elif "assignee_id" in updates and updates["assignee_id"] != task.assignee_id:
        new_emp = None
        if updates["assignee_id"]:
            new_emp = db.query(Employee).filter(Employee.id == updates["assignee_id"]).first()
            if new_emp:
                task.assignees.clear()
                task.assignees.append(new_emp)
                task.assignee_id = new_emp.id
        else:
            task.assignees.clear()
            task.assignee_id = None
            
        new_name = new_emp.user.full_name if new_emp and new_emp.user else "Unassigned"
        log_activity(
            db, task_id, current_user.id,
            "assigned",
            f"Assigned to {new_name}",
            {"assignee_id": updates["assignee_id"]}
        )

    # ── Due date change ────────────────────────────────────
    if "due_date" in updates and updates["due_date"] != task.due_date:
        log_activity(
            db, task_id, current_user.id,
            "due_date_changed",
            f"Changed due date to {updates['due_date'] or 'none'}",
            {"from": task.due_date, "to": updates["due_date"]}
        )

    for field, value in updates.items():
        setattr(task, field, value)

    db.commit()
    db.refresh(task)
    if "status" in updates:
        status_label = str(updates["status"]).replace('_', ' ').title()
        msg = f'Status updated to {status_label}'
        if task.assignee_id:
            _create_notification(db, task.assignee_id, f"Task Status Changed", msg, NotificationType.task_updated, task.id, "task")
        if task.project and task.project.manager and task.project.manager.user_id and task.project.manager.user_id != task.assignee_id:
            _create_notification(db, task.project.manager.user_id, f"Task Status Changed", f'"{task.title}" {msg} by {current_user.full_name}', NotificationType.task_updated, task.id, "task")
    else:
        if task.assignee_id:
            _create_notification(db, task.assignee_id, f"Task Updated", f'"{task.title}" details were updated.', NotificationType.task_updated, task.id, "task")
    db.commit()
    return enrich_task(task, db)


@router.delete("/tasks/{task_id}", status_code=204)
def delete_task(task_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    check_project_access(task.project, current_user)
    db.delete(task)
    db.commit()


# ── Subtasks ───────────────────────────────────────────────

@router.get("/tasks/{task_id}/subtasks", response_model=List[TaskRead])
def list_subtasks(task_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    parent = db.query(Task).filter(Task.id == task_id).first()
    if not parent:
        raise HTTPException(status_code=404, detail="Task not found")
    check_project_access(parent.project, current_user)
    subtasks = db.query(Task).filter(Task.parent_task_id == task_id).options(*TASK_READ_LOAD_OPTIONS).order_by(Task.position, Task.created_at).all()
    return enrich_tasks_batch(subtasks, db)


@router.post("/tasks/{task_id}/subtasks", response_model=TaskRead, status_code=201)
def create_subtask(
    task_id: int,
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    parent = db.query(Task).filter(Task.id == task_id).first()
    if not parent:
        raise HTTPException(status_code=404, detail="Parent task not found")
    check_project_access(parent.project, current_user)

    data = payload.model_dump()
    data["project_id"] = parent.project_id
    data["parent_task_id"] = task_id
    data["created_by_id"] = current_user.id
    data["position"] = 0


    task = Task(**data)
    db.add(task)
    db.flush()

    log_activity(db, task.id, current_user.id, "created", f"Created subtask \"{task.title}\"")
    db.commit()
    db.refresh(task)
    return enrich_task(task, db)


# ── Task Activity ──────────────────────────────────────────

@router.get("/tasks/{task_id}/activity", response_model=List[TaskActivityRead])
def get_task_activity(task_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    check_project_access(task.project, current_user)
    
    entries = db.query(TaskActivity).filter(
        TaskActivity.task_id == task_id
    ).order_by(TaskActivity.created_at.desc()).limit(50).all()
    result = []
    for entry in entries:
        actor_name = None
        if entry.actor_id:
            user = db.query(User).filter(User.id == entry.actor_id).first()
            actor_name = user.full_name if user else None
        result.append(TaskActivityRead(
            id=entry.id,
            task_id=entry.task_id,
            actor_id=entry.actor_id,
            actor_name=actor_name,
            event_type=entry.event_type,
            description=entry.description,
            payload=entry.payload,
            created_at=entry.created_at,
        ))
    return result


# ── Task Comments ─────────────────────────────────────────

@router.get("/tasks/{task_id}/comments", response_model=List[TaskCommentRead])
def list_comments(task_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    check_project_access(task.project, current_user)
    
    comments = db.query(TaskComment).filter(TaskComment.task_id == task_id).order_by(TaskComment.created_at).all()
    result = []
    for c in comments:
        data = TaskCommentRead.model_validate(c)
        if c.author_id:
            user = db.query(User).filter(User.id == c.author_id).first()
            data.author_name = user.full_name if user else None
        result.append(data)
    return result


@router.post("/tasks/{task_id}/comments", response_model=TaskCommentRead, status_code=201)
def add_comment(
    task_id: int,
    payload: TaskCommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    check_project_access(task.project, current_user)

    comment = TaskComment(task_id=task_id, author_id=current_user.id, content=payload.content)
    db.add(comment)
    db.flush()

    log_activity(
        db, task_id, current_user.id,
        "comment_added", f"Added a comment",
        {"comment_id": comment.id}
    )

    db.commit()
    db.refresh(comment)
    data = TaskCommentRead.model_validate(comment)
    data.author_name = current_user.full_name
    return data


def check_can_manage_comment(comment: TaskComment, task: Task, current_user: User):
    """
    Check if the user is authorized to edit or delete a comment.
    Allowed for:
    - Author of the comment ('those who message')
    - Admin, Super Admin, Manager
    - Team Lead ('team_lead', 'tl', or assigned manager employee)
    """
    role = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role).lower()
    
    # 1. Author of the comment
    if comment.author_id == current_user.id:
        return
        
    # 2. Admin, Super Admin, Manager
    if role in ("admin", "super_admin", "manager"):
        return
        
    # 3. Team Lead
    if role in ("team_lead", "tl"):
        return
        
    # 4. Project Manager / Lead employee
    if task.project and current_user.employee and task.project.manager_id == current_user.employee.id:
        return

    raise HTTPException(
        status_code=403,
        detail="You do not have permission to edit or delete this comment."
    )


@router.put("/tasks/{task_id}/comments/{comment_id}", response_model=TaskCommentRead)
def update_comment(
    task_id: int,
    comment_id: int,
    payload: TaskCommentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    check_project_access(task.project, current_user)

    comment = db.query(TaskComment).filter(TaskComment.id == comment_id, TaskComment.task_id == task_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")

    check_can_manage_comment(comment, task, current_user)

    if not payload.content.strip():
        raise HTTPException(status_code=400, detail="Comment content cannot be empty")

    comment.content = payload.content.strip()
    comment.updated_at = datetime.utcnow()
    db.flush()

    log_activity(
        db, task_id, current_user.id,
        "comment_updated", "Edited a comment",
        {"comment_id": comment.id}
    )

    db.commit()
    db.refresh(comment)
    data = TaskCommentRead.model_validate(comment)
    author = db.query(User).filter(User.id == comment.author_id).first()
    data.author_name = author.full_name if author else None
    return data


@router.delete("/tasks/{task_id}/comments/{comment_id}", status_code=204)
def delete_comment(
    task_id: int,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    check_project_access(task.project, current_user)

    comment = db.query(TaskComment).filter(TaskComment.id == comment_id, TaskComment.task_id == task_id).first()
    if not comment:
        raise HTTPException(status_code=404, detail="Comment not found")

    check_can_manage_comment(comment, task, current_user)

    db.delete(comment)
    log_activity(
        db, task_id, current_user.id,
        "comment_deleted", "Deleted a comment",
        {"comment_id": comment_id}
    )
    db.commit()
    return None


# ── Dashboard stats ───────────────────────────────────────

@router.get("/organizations/{org_id}/dashboard")
def get_dashboard_stats(
    org_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    project_query = db.query(Project.id).filter(Project.organization_id == org_id)
    if current_user.role == "team_lead":
        if not current_user.employee:
            project_query = db.query(Project.id).filter(False) # empty
        else:
            project_query = project_query.filter(Project.manager_id == current_user.employee.id)

    from sqlalchemy import case, func
    
    # One query for projects
    project_stats = db.query(
        func.count(Project.id).label("total_projects"),
        func.sum(case((Project.status == "active", 1), else_=0)).label("active_projects")
    ).filter(Project.id.in_(project_query)).first()
    
    # One query for tasks
    task_stats = db.query(
        func.count(Task.id).label("total_tasks"),
        func.sum(case((Task.status == "completed", 1), else_=0)).label("completed_tasks"),
        func.sum(case((Task.status == "in_progress", 1), else_=0)).label("in_progress_tasks"),
        func.sum(case((Task.status.notin_(["completed", "cancelled"]) & (Task.due_date != None), 1), else_=0)).label("overdue_tasks")
    ).filter(Task.project_id.in_(project_query)).first()

    total_projects = project_stats.total_projects or 0
    active_projects = project_stats.active_projects or 0
    total_tasks = task_stats.total_tasks or 0
    completed_tasks = task_stats.completed_tasks or 0
    in_progress_tasks = task_stats.in_progress_tasks or 0
    overdue_tasks = task_stats.overdue_tasks or 0

    return {
        "total_projects": total_projects,
        "active_projects": active_projects,
        "total_tasks": total_tasks,
        "completed_tasks": completed_tasks,
        "in_progress_tasks": in_progress_tasks,
        "overdue_tasks": overdue_tasks,
        "completion_rate": round((completed_tasks / total_tasks * 100) if total_tasks else 0, 1),
    }


@router.get('/organizations/{org_id}/my-tasks', response_model=List[TaskRead])
def my_tasks(
    org_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    employee = db.query(Employee).filter(
        Employee.organization_id == org_id, Employee.user_id == current_user.id
    ).first()
    if not employee:
        tasks = db.query(Task).outerjoin(Project).filter(
            (Project.organization_id == org_id) | (Task.project_id.is_(None)),
            Task.parent_task_id == None,
            Task.created_by_id == current_user.id
        ).options(*TASK_READ_LOAD_OPTIONS).order_by(Task.start_date.desc().nulls_last(), Task.due_date.desc().nulls_last(), Task.created_at.desc()).all()
        return enrich_tasks_batch(tasks, db)

    tasks = db.query(Task).outerjoin(Project).filter(
        (Project.organization_id == org_id) | (Task.project_id.is_(None)),
        Task.parent_task_id == None,
        (Task.assignees.any(Employee.id == employee.id)) | (Task.created_by_id == current_user.id)
    ).options(*TASK_READ_LOAD_OPTIONS).order_by(Task.start_date.desc().nulls_last(), Task.due_date.desc().nulls_last(), Task.created_at.desc()).all()

    return enrich_tasks_batch(tasks, db)


# ── Project Scheduling & Projections (Calendar, Timeline, Gantt) ─────

@router.get("/projects/{project_id}/schedule-health")
def get_project_schedule_health(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    check_project_access(project, current_user)
    return compute_project_schedule_health(project_id, db)


@router.get("/organizations/{org_id}/calendar")
def get_organization_calendar(
    org_id: int,
    assignee_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    projects_query = db.query(Project).filter(Project.organization_id == org_id)
    if current_user.role == "team_lead" and current_user.employee:
        projects_query = projects_query.filter(Project.manager_id == current_user.employee.id)
    projects = projects_query.all()
    if not projects:
        return {"scheduled_tasks": [], "unscheduled_tasks": [], "milestones": []}

    project_ids = [p.id for p in projects]

    query = (
        db.query(Task)
        .filter(Task.project_id.in_(project_ids))
        .options(
            joinedload(Task.assignee).joinedload(Employee.user),
            selectinload(Task.assignees).joinedload(Employee.user),
            joinedload(Task.project).joinedload(Project.manager),
            joinedload(Task.milestone),
            selectinload(Task.comments),
            selectinload(Task.subtasks)
        )
    )
    if assignee_id:
        query = query.filter(Task.assignees.any(Employee.id == assignee_id))
    if status:
        query = query.filter(Task.status == status)
    if priority:
        query = query.filter(Task.priority == priority)

    all_tasks = query.all()

    # Pre-fetch all dependencies for all projects in ONE query
    all_deps = db.query(TaskDependency).filter(TaskDependency.project_id.in_(project_ids)).all()
    blocked_by_map: Dict[int, List[int]] = defaultdict(list)
    blocking_map: Dict[int, List[int]] = defaultdict(list)
    for dep in all_deps:
        blocked_by_map[dep.target_task_id].append(dep.source_task_id)
        blocking_map[dep.source_task_id].append(dep.target_task_id)

    task_map = {t.id: t for t in all_tasks}
    missing_ids = {
        src_id
        for src_list in blocked_by_map.values()
        for src_id in src_list
        if src_id not in task_map
    }
    if missing_ids:
        missing_tasks = db.query(Task).filter(Task.id.in_(missing_ids)).all()
        for mt in missing_tasks:
            task_map[mt.id] = mt

    today_str = date.today().strftime("%Y-%m-%d")
    sched_map: Dict[int, Dict[str, Any]] = {
        t.id: compute_task_eta_and_schedule_in_memory(t, blocked_by_map, blocking_map, task_map, today_str)
        for t in all_tasks
    }

    scheduled = [build_task_read_model(t, db, sched=sched_map.get(t.id)) for t in all_tasks if t.start_date or t.due_date]
    unscheduled = [build_task_read_model(t, db, sched=sched_map.get(t.id)) for t in all_tasks if not t.start_date and not t.due_date]

    milestones = (
        db.query(Milestone)
        .filter(Milestone.project_id.in_(project_ids))
        .options(
            selectinload(Milestone.tasks),
            joinedload(Milestone.owner).joinedload(Employee.user)
        )
        .all()
    )
    milestone_reads = [build_milestone_read_model(m, db) for m in milestones]

    return {
        "scheduled_tasks": scheduled,
        "unscheduled_tasks": unscheduled,
        "milestones": milestone_reads,
    }


@router.get("/projects/{project_id}/calendar")
def get_project_calendar(
    project_id: int,
    assignee_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    check_project_access(project, current_user)

    query = (
        db.query(Task)
        .filter(Task.project_id == project_id)
        .options(
            joinedload(Task.assignee).joinedload(Employee.user),
            selectinload(Task.assignees).joinedload(Employee.user),
            joinedload(Task.project).joinedload(Project.manager),
            joinedload(Task.milestone),
            selectinload(Task.comments),
            selectinload(Task.subtasks)
        )
    )
    if assignee_id:
        query = query.filter(Task.assignees.any(Employee.id == assignee_id))
    if status:
        query = query.filter(Task.status == status)
    if priority:
        query = query.filter(Task.priority == priority)

    all_tasks = query.all()

    # Pre-fetch all dependencies for the project in ONE query
    project_deps = db.query(TaskDependency).filter(TaskDependency.project_id == project_id).all()
    blocked_by_map: Dict[int, List[int]] = defaultdict(list)
    blocking_map: Dict[int, List[int]] = defaultdict(list)
    for dep in project_deps:
        blocked_by_map[dep.target_task_id].append(dep.source_task_id)
        blocking_map[dep.source_task_id].append(dep.target_task_id)

    task_map = {t.id: t for t in all_tasks}
    missing_ids = {
        src_id
        for src_list in blocked_by_map.values()
        for src_id in src_list
        if src_id not in task_map
    }
    if missing_ids:
        missing_tasks = db.query(Task).filter(Task.id.in_(missing_ids)).all()
        for mt in missing_tasks:
            task_map[mt.id] = mt

    today_str = date.today().strftime("%Y-%m-%d")
    sched_map: Dict[int, Dict[str, Any]] = {
        t.id: compute_task_eta_and_schedule_in_memory(t, blocked_by_map, blocking_map, task_map, today_str)
        for t in all_tasks
    }

    scheduled = [build_task_read_model(t, db, sched=sched_map.get(t.id)) for t in all_tasks if t.start_date or t.due_date]
    unscheduled = [build_task_read_model(t, db, sched=sched_map.get(t.id)) for t in all_tasks if not t.start_date and not t.due_date]

    sp_tasks = get_sharepoint_tasks_for_project(project.name, project.id)
    # Apply basic filters for SP tasks
    if status:
        sp_tasks = [t for t in sp_tasks if t.status.value == status or t.status == status]
    if assignee_id:
        sp_tasks = []
        
    for t in sp_tasks:
        if t.start_date or t.due_date:
            scheduled.append(t)
        else:
            unscheduled.append(t)

    milestones = (
        db.query(Milestone)
        .filter(Milestone.project_id == project_id)
        .options(
            selectinload(Milestone.tasks),
            joinedload(Milestone.owner).joinedload(Employee.user)
        )
        .all()
    )
    milestone_reads = [build_milestone_read_model(m, db) for m in milestones]

    health_summary = compute_project_schedule_health(
        project_id, db,
        precomputed_scheds=sched_map,
        preloaded_tasks=all_tasks,
        preloaded_milestones=milestones
    )

    return {
        "scheduled_tasks": scheduled,
        "unscheduled_tasks": unscheduled,
        "milestones": milestone_reads,
        "health_summary": health_summary,
    }



@router.get("/projects/{project_id}/timeline")
def get_project_timeline(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    check_project_access(project, current_user)

    tasks = db.query(Task).filter(Task.project_id == project_id).options(*TASK_READ_LOAD_OPTIONS).order_by(Task.start_date.asc().nulls_last(), Task.due_date.asc().nulls_last()).all()
    milestones = db.query(Milestone).filter(Milestone.project_id == project_id).order_by(Milestone.target_date.asc()).all()
    deps = db.query(TaskDependency).filter(TaskDependency.project_id == project_id).all()

    dep_reads = []
    for d in deps:
        dep_reads.append(TaskDependencyRead(
            id=d.id,
            project_id=d.project_id,
            source_task_id=d.source_task_id,
            target_task_id=d.target_task_id,
            dependency_type=d.dependency_type.value if hasattr(d.dependency_type, "value") else str(d.dependency_type),
            source_task_title=d.source_task.title if d.source_task else None,
            target_task_title=d.target_task.title if d.target_task else None,
            created_at=d.created_at,
        ))

    db_tasks = enrich_tasks_batch(tasks, db)
    sp_tasks = get_sharepoint_tasks_for_project(project.name, project.id)

    return {
        "tasks": db_tasks + sp_tasks,
        "milestones": [build_milestone_read_model(m, db) for m in milestones],
        "dependencies": dep_reads,
        "health_summary": compute_project_schedule_health(project_id, db),
    }


@router.get("/projects/{project_id}/gantt")
def get_project_gantt(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    return get_project_timeline(project_id, db=db, current_user=current_user)


# ── Milestones ─────────────────────────────────────────────

@router.get("/projects/{project_id}/milestones", response_model=List[MilestoneRead])
def list_milestones(project_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    check_project_access(project, current_user)
    
    milestones = db.query(Milestone).filter(Milestone.project_id == project_id).order_by(Milestone.target_date.asc()).all()
    return [build_milestone_read_model(m, db) for m in milestones]


@router.post("/projects/{project_id}/milestones", response_model=MilestoneRead, status_code=201)
def create_milestone(
    project_id: int,
    payload: MilestoneCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    check_project_access(project, current_user)

    m = Milestone(
        project_id=project_id,
        name=payload.name,
        description=payload.description,
        target_date=payload.target_date,
        owner_id=payload.owner_id,
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    return build_milestone_read_model(m, db)


@router.patch("/milestones/{milestone_id}", response_model=MilestoneRead)
def update_milestone(
    milestone_id: int,
    payload: MilestoneUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    m = db.query(Milestone).filter(Milestone.id == milestone_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Milestone not found")
    check_project_access(m.project, current_user)
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(m, field, val)
    db.commit()
    db.refresh(m)
    return build_milestone_read_model(m, db)


@router.delete("/milestones/{milestone_id}", status_code=204)
def delete_milestone(milestone_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    m = db.query(Milestone).filter(Milestone.id == milestone_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Milestone not found")
    check_project_access(m.project, current_user)
    db.delete(m)
    db.commit()


# ── Task Dependencies & Schedule Updating ──────────────────

@router.patch("/tasks/{task_id}/schedule", response_model=TaskRead)
def update_task_schedule(
    task_id: int,
    payload: TaskScheduleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    check_project_access(task.project, current_user)

    old_start = task.start_date
    old_due = task.due_date

    if payload.start_date is not None:
        task.start_date = payload.start_date
    if payload.due_date is not None:
        task.due_date = payload.due_date
    if payload.estimated_hours is not None:
        task.estimated_hours = payload.estimated_hours

    # Validate dates start_date <= due_date if both exist
    if task.start_date and task.due_date and task.start_date > task.due_date:
        raise HTTPException(status_code=400, detail="Start date cannot be after due date.")

    if old_due != task.due_date or old_start != task.start_date:
        log_activity(
            db, task_id, current_user.id,
            "schedule_changed",
            f"Rescheduled: {task.start_date or 'N/A'} → {task.due_date or 'N/A'}",
            {"old_start": old_start, "old_due": old_due, "new_start": task.start_date, "new_due": task.due_date}
        )

    db.commit()
    db.refresh(task)
    return enrich_task(task, db)


@router.get("/tasks/{task_id}/dependencies", response_model=List[TaskDependencyRead])
def list_task_dependencies(task_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    check_project_access(task.project, current_user)

    deps = db.query(TaskDependency).filter(
        (TaskDependency.source_task_id == task_id) | (TaskDependency.target_task_id == task_id)
    ).all()

    result = []
    for d in deps:
        result.append(TaskDependencyRead(
            id=d.id,
            project_id=d.project_id,
            source_task_id=d.source_task_id,
            target_task_id=d.target_task_id,
            dependency_type=d.dependency_type.value if hasattr(d.dependency_type, "value") else str(d.dependency_type),
            source_task_title=d.source_task.title if d.source_task else None,
            target_task_title=d.target_task.title if d.target_task else None,
            created_at=d.created_at,
        ))
    return result


@router.post("/tasks/{task_id}/dependencies", response_model=TaskDependencyRead, status_code=201)
def add_task_dependency(
    task_id: int,
    payload: TaskDependencyCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    check_project_access(task.project, current_user)

    # Validate cycle
    validate_no_dependency_cycle(db, task.project_id, payload.source_task_id, payload.target_task_id)

    # Check existing
    existing = db.query(TaskDependency).filter(
        TaskDependency.source_task_id == payload.source_task_id,
        TaskDependency.target_task_id == payload.target_task_id
    ).first()

    if existing:
        raise HTTPException(status_code=400, detail="Dependency relationship already exists.")

    dep = TaskDependency(
        project_id=task.project_id,
        source_task_id=payload.source_task_id,
        target_task_id=payload.target_task_id,
        dependency_type=payload.dependency_type,
        created_by_id=current_user.id,
    )
    db.add(dep)
    db.flush()

    src_task = db.query(Task).filter(Task.id == payload.source_task_id).first()
    tgt_task = db.query(Task).filter(Task.id == payload.target_task_id).first()
    log_activity(
        db, payload.target_task_id, current_user.id,
        "dependency_added",
        f"Added dependency: '{src_task.title if src_task else 'Task'}' blocks '{tgt_task.title if tgt_task else 'Task'}'"
    )

    db.commit()
    db.refresh(dep)

    return TaskDependencyRead(
        id=dep.id,
        project_id=dep.project_id,
        source_task_id=dep.source_task_id,
        target_task_id=dep.target_task_id,
        dependency_type=dep.dependency_type.value if hasattr(dep.dependency_type, "value") else str(dep.dependency_type),
        source_task_title=dep.source_task.title if dep.source_task else None,
        target_task_title=dep.target_task.title if dep.target_task else None,
        created_at=dep.created_at,
    )


@router.delete("/dependencies/{dependency_id}", status_code=204)
def delete_task_dependency(dependency_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_active_user)):
    dep = db.query(TaskDependency).filter(TaskDependency.id == dependency_id).first()
    if not dep:
        raise HTTPException(status_code=404, detail="Dependency not found")
    
    project = db.query(Project).filter(Project.id == dep.project_id).first()
    if project:
        check_project_access(project, current_user)
        
    db.delete(dep)
    db.commit()

