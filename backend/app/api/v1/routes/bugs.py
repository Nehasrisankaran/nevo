from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload, selectinload
from sqlalchemy import func, or_
from typing import List, Optional
from datetime import datetime
import uuid

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.models import User, Task, Project, Employee, Bug, BugStatus, BugComment, TaskStatus
from app.schemas.schemas import BugCreate, BugRead, BugUpdate, BugCommentCreate, BugCommentRead, TaskRead

router = APIRouter(prefix="/bugs", tags=["bugs"])

def _find_bug_by_id_or_code(db: Session, org_id: int, bug_id: str) -> Optional[Bug]:
    query = (
        db.query(Bug)
        .join(Project)
        .filter(Project.organization_id == org_id)
        .options(
            joinedload(Bug.project),
            joinedload(Bug.assignee),
            joinedload(Bug.reported_by),
            selectinload(Bug.comments).joinedload(BugComment.author)
        )
    )
    if str(bug_id).isdigit():
        return query.filter(or_(Bug.id == int(bug_id), Bug.bug_id == str(bug_id))).first()
    return query.filter(Bug.bug_id == str(bug_id)).first()


@router.get("/testable-tasks", response_model=List[TaskRead])
def get_testable_tasks(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = current_user.organization_id
    tasks = db.query(Task).join(Project).filter(
        Project.organization_id == org_id,
        Task.status == TaskStatus.qa_analysis
    ).order_by(Task.updated_at.desc()).all()
    return tasks

def _get_org_id(current_user: User) -> int:
    return current_user.organization_id

def _generate_bug_id(db: Session, org_id: int, issue_type: str = "Bug") -> str:
    # Get highest bug number for org
    latest_bug = db.query(Bug).join(Project).filter(Project.organization_id == org_id).order_by(Bug.id.desc()).first()
    
    prefix_map = {
        "Bug": "FD-BUG",
        "Fix": "FD-FIX",
        "Enhancement": "FD-ENH",
        "New Feature": "FD-FEAT",
        "UI Issue": "FD-UI",
        "Other": "FD-OTH"
    }
    prefix = prefix_map.get(issue_type, "FD-OTH")

    if not latest_bug:
        return f"{prefix}-000001"
    
    # Try to extract number from previous format
    try:
        parts = latest_bug.bug_id.split("_") if "_" in latest_bug.bug_id else latest_bug.bug_id.split("-")
        num = int(parts[-1])
        return f"{prefix}-{num + 1:06d}"
    except:
        return f"{prefix}-{uuid.uuid4().hex[:6].upper()}"

@router.get("", response_model=List[BugRead])
def list_bugs(
    task_id: Optional[int] = None,
    project_id: Optional[int] = None,
    status: Optional[BugStatus] = None,
    assignee_id: Optional[int] = None,
    assigned_to_me: Optional[bool] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = _get_org_id(current_user)
    
    # Base query for bugs in the organization
    query = (
        db.query(Bug)
        .join(Project)
        .filter(Project.organization_id == org_id)
        .options(joinedload(Bug.project), joinedload(Bug.assignee))
    )
    
    if task_id:
        query = query.filter(Bug.task_id == task_id)
    if project_id:
        query = query.filter(Bug.project_id == project_id)
    if status:
        query = query.filter(Bug.status == status)
    if assignee_id:
        query = query.filter(Bug.assignee_id == assignee_id)
    if assigned_to_me:
        if current_user.employee:
            query = query.filter(
                or_(
                    Bug.assignee_id == current_user.employee.id,
                    Bug.assignee_name.ilike(f"%{current_user.full_name}%") if current_user.full_name else False
                )
            )
        elif current_user.full_name:
            query = query.filter(Bug.assignee_name.ilike(f"%{current_user.full_name}%"))
        
    return query.order_by(Bug.created_at.desc()).all()


@router.post("", response_model=BugRead)
def create_bug(
    bug_in: BugCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = _get_org_id(current_user)
    
    task = None
    if bug_in.task_id:
        task = db.query(Task).filter(Task.id == bug_in.task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")
        if task.project.organization_id != org_id:
            raise HTTPException(status_code=403, detail="Not authorized")
        project_id = task.project_id
        
        assignee_id = bug_in.assignee_id
        if not assignee_id:
            if task.assignees:
                assignee_id = task.assignees[0].id
            else:
                assignee_id = task.assignee_id
    else:
        project = db.query(Project).filter(Project.id == bug_in.project_id).first()
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")
        if project.organization_id != org_id:
            raise HTTPException(status_code=403, detail="Not authorized")
        project_id = project.id
        assignee_id = bug_in.assignee_id
        
    # Create the bug
    db_bug = Bug(
        bug_id=_generate_bug_id(db, org_id, bug_in.issue_type),
        task_id=task.id if task else None,
        project_id=project_id,
        title=bug_in.title,
        module=bug_in.module,
        description=bug_in.description,
        environment=bug_in.environment,
        product_type=bug_in.product_type,
        issue_type=bug_in.issue_type,
        priority=bug_in.priority,
        teams_involved=bug_in.teams_involved,
        assignee_id=assignee_id,
        reported_by_id=current_user.employee.id if current_user.employee else None,
        status=BugStatus.open,
        eta=bug_in.eta,
        evidence_url=bug_in.evidence_url
    )
    
    db.add(db_bug)
    
    from app.models.models import TaskActivity
    if task:
        # Business Logic: Revert task to In Progress if it is In Review and a bug is raised
        if task.status == TaskStatus.in_review:
            task.status = TaskStatus.in_progress
            revert_act = TaskActivity(
                task_id=task.id,
                actor_id=current_user.id,
                event_type="status_changed",
                description="reverted task to 'In Progress' due to a newly raised bug."
            )
            db.add(revert_act)
        
        act = TaskActivity(
            task_id=task.id,
            actor_id=current_user.id,
            event_type="bug_raised",
            description=f"raised a new bug: {db_bug.bug_id}."
        )
        db.add(act)
        
    db.commit()
    db.refresh(db_bug)
    return db_bug


@router.get("/{bug_id}", response_model=BugRead)
def get_bug(
    bug_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = _get_org_id(current_user)
    bug = _find_bug_by_id_or_code(db, org_id, bug_id)
    if not bug:
        raise HTTPException(status_code=404, detail="Bug not found")
        
    return bug


@router.patch("/{bug_id}", response_model=BugRead)
def update_bug(
    bug_id: str,
    bug_in: BugUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = _get_org_id(current_user)
    bug = _find_bug_by_id_or_code(db, org_id, bug_id)
    
    if not bug:
        raise HTTPException(status_code=404, detail="Bug not found")
        
    role = getattr(current_user.role, 'value', current_user.role)
    
    # Check status transition permissions
    if bug_in.status and bug_in.status != bug.status:
        if bug_in.status == BugStatus.qa_verified or bug_in.status == BugStatus.reopened:
            if role != "qa" and role not in ["admin", "super_admin", "manager"]:
                raise HTTPException(status_code=403, detail="Only QA or Admin can verify or reopen bugs")
                
        if bug_in.status == BugStatus.fixed:
            if role == "qa":
                raise HTTPException(status_code=403, detail="QA cannot mark bugs as fixed, only developers")
                
        if bug_in.status == BugStatus.qa_verified:
            bug.closed_at = datetime.utcnow()
            
    old_dev_status = bug.developer_status

    # Update fields
    update_data = bug_in.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(bug, field, value)
        
    if bug_in.status:
        from app.models.models import TaskActivity
        if bug.task_id:
            act = TaskActivity(
                task_id=bug.task_id,
                actor_id=current_user.id,
                event_type="status_changed",
                description=f"updated bug {bug.bug_id} status to '{bug_in.status}'."
            )
            db.add(act)

    if bug_in.developer_status == "fixed" and getattr(bug_in, "developer_status", None) != old_dev_status:
        from app.models.notification import Notification, NotificationType
        if bug.reported_by_id:
            reporter = db.query(Employee).filter(Employee.id == bug.reported_by_id).first()
            if reporter and reporter.user_id:
                notif = Notification(
                    user_id=reporter.user_id,
                    title="Bug Fixed Ready for QA",
                    message=f"The bug '{bug.bug_id}: {bug.title}' has been fixed by the developer. Please verify it.",
                    type=NotificationType.system,
                    related_entity_id=bug.id,
                    related_entity_type="bug"
                )
                db.add(notif)
        
    db.commit()
    db.refresh(bug)
    return bug


@router.post("/{bug_id}/comments", response_model=BugCommentRead)
def add_bug_comment(
    bug_id: str,
    comment_in: BugCommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = _get_org_id(current_user)
    bug = _find_bug_by_id_or_code(db, org_id, bug_id)
    if not bug:
        raise HTTPException(status_code=404, detail="Bug not found")
        
    comment = BugComment(
        bug_id=bug.id,
        author_id=current_user.id,
        content=comment_in.content
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment

@router.delete("/{bug_id}")
def delete_bug(
    bug_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    org_id = _get_org_id(current_user)
    bug = _find_bug_by_id_or_code(db, org_id, bug_id)
    if not bug:
        raise HTTPException(status_code=404, detail="Bug not found")
        
    db.delete(bug)
    db.commit()
    return {"message": "Bug deleted successfully"}
