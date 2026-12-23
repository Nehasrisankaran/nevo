from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.db.session import get_db
from app.models.models import Department, User, Employee, EmploymentStatus, DepartmentStatus, Task, TaskActivity, TaskStatus
from app.schemas.schemas import DepartmentCreate, DepartmentRead, DepartmentUpdate
from app.core.deps import get_current_active_user as get_current_user

router = APIRouter()

@router.get("", response_model=List[dict])
def get_departments(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    departments = db.query(Department).filter(Department.organization_id == current_user.organization_id).all()
    
    result = []
    for dept in departments:
        head_name = dept.head_employee.user.full_name if dept.head_employee and dept.head_employee.user else None
        
        # Calculate utilization and active projects loosely or keep it simple
        emp_ids = [e.id for e in dept.employees if e.status == EmploymentStatus.active]
        active_projects_count = 0
        if emp_ids:
            active_projects = set()
            for e in dept.employees:
                if e.status == EmploymentStatus.active:
                    for p in e.projects:
                        if p.status == "active":
                            active_projects.add(p.id)
            active_projects_count = len(active_projects)
            
        result.append({
            "id": dept.id,
            "name": dept.name,
            "code": dept.code,
            "description": dept.description,
            "status": dept.status.value if isinstance(dept.status, DepartmentStatus) else dept.status,
            "head": {
                "id": dept.head_employee_id,
                "name": head_name
            } if head_name else None,
            "employee_count": len(emp_ids),
            "active_project_count": active_projects_count,
            "utilization": 85 # Mocked loosely for now, real calculation would require more complex queries
        })
    return result

@router.post("", response_model=DepartmentRead)
def create_department(dept_in: DepartmentCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    new_dept = Department(
        name=dept_in.name,
        code=dept_in.code,
        description=dept_in.description,
        organization_id=dept_in.organization_id or current_user.organization_id,
        head_employee_id=dept_in.head_employee_id,
        status=dept_in.status or "active"
    )
    db.add(new_dept)
    db.commit()
    db.refresh(new_dept)
    return new_dept

@router.get("/{department_id}")
def get_department(department_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    dept = db.query(Department).filter(Department.id == department_id, Department.organization_id == current_user.organization_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
        
    head_name = dept.head_employee.user.full_name if dept.head_employee and dept.head_employee.user else None
    
    emp_ids = [e.id for e in dept.employees if e.status == EmploymentStatus.active]
    
    active_projects = set()
    completed_projects = set()
    pending_tasks = 0
    overdue_tasks = 0
    workload = 0.0
    pending_tasks_by_person = []
    
    from dateutil.parser import parse
    from datetime import datetime
    today = datetime.utcnow().date()
    
    for e in dept.employees:
        if e.status != EmploymentStatus.active:
            continue
        emp_pending = 0
        emp_workload = 0.0
        
        for p in e.projects:
            if p.status == "active":
                active_projects.add(p.id)
            elif p.status == "completed":
                completed_projects.add(p.id)
                
        for t in e.assigned_tasks:
            t_status = t.status.value if hasattr(t.status, 'value') else str(t.status)
            if t_status not in ("completed", "cancelled"):
                pending_tasks += 1
                emp_pending += 1
                hours = t.estimated_hours or 0.0
                workload += hours
                emp_workload += hours
                
                if t.due_date:
                    try:
                        d_date = parse(t.due_date, dayfirst=False).date()
                        if d_date < today:
                            overdue_tasks += 1
                    except:
                        pass
                        
        pending_tasks_by_person.append({
            "employee_id": e.id,
            "name": e.user.full_name if e.user else "Unknown",
            "pending_tasks": emp_pending,
            "workload_hours": emp_workload
        })
    
    return {
        "id": dept.id,
        "name": dept.name,
        "code": dept.code,
        "description": dept.description,
        "status": dept.status.value if hasattr(dept.status, 'value') else dept.status,
        "head": {
            "id": dept.head_employee_id,
            "name": head_name
        } if head_name else None,
        "employee_count": len(emp_ids),
        "active_project_count": len(active_projects),
        "completed_project_count": len(completed_projects),
        "utilization": 87, # Still placeholder for complex calculation
        "pending_tasks": pending_tasks,
        "overdue_tasks": overdue_tasks,
        "total_workload_hours": workload,
        "pending_tasks_by_person": pending_tasks_by_person
    }

@router.put("/{department_id}", response_model=DepartmentRead)
def update_department(department_id: int, dept_in: DepartmentUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    dept = db.query(Department).filter(Department.id == department_id, Department.organization_id == current_user.organization_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
        
    update_data = dept_in.dict(exclude_unset=True)
    for key, value in update_data.items():
        setattr(dept, key, value)
        
    db.commit()
    db.refresh(dept)
    return dept

@router.get("/{department_id}/employees")
def get_department_employees(department_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    dept = db.query(Department).filter(Department.id == department_id, Department.organization_id == current_user.organization_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
        
    result = []
    for emp in dept.employees:
        if emp.status != EmploymentStatus.active:
            continue
        manager = db.query(Employee).filter(Employee.id == emp.reporting_manager_id).first() if emp.reporting_manager_id else None
        manager_name = manager.user.full_name if manager and manager.user else None
        
        user_full_name = emp.user.full_name if emp.user else "Unknown"
        user_email = emp.user.email if emp.user else ""
        user_id = emp.user.id if emp.user else None
        active_proj_count = len([p for p in emp.projects if p.status == 'active'])
        
        result.append({
            "id": emp.id,
            "user_id": user_id,
            "name": user_full_name,
            "full_name": user_full_name,
            "email": user_email,
            "designation": emp.designation,
            "status": emp.status.value if hasattr(emp.status, 'value') else emp.status,
            "projects_count": active_proj_count,
            "active_projects_count": active_proj_count,
            "manager": manager_name,
            "manager_name": manager_name,
            "avatar_url": emp.avatar_url
        })
    return result

@router.get("/{department_id}/projects")
def get_department_projects(department_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    dept = db.query(Department).filter(Department.id == department_id, Department.organization_id == current_user.organization_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
        
    projects = set()
    for emp in dept.employees:
        if emp.status == EmploymentStatus.active:
            for p in emp.projects:
                projects.add(p)
                
    result = []
    for p in projects:
        manager_name = p.manager.user.full_name if p.manager and p.manager.user else None
        
        # Calculate progress
        total_tasks = len(p.tasks)
        completed_tasks = sum(1 for t in p.tasks if t.status.value == 'completed') if total_tasks > 0 else 0
        progress = int((completed_tasks / total_tasks) * 100) if total_tasks > 0 else 0
        
        # Department involvement
        dept_members = sum(1 for m in p.members if m.department_id == department_id)
        
        result.append({
            "id": p.id,
            "name": p.name,
            "status": p.status.value if hasattr(p.status, 'value') else p.status,
            "manager": manager_name,
            "progress": progress,
            "deadline": p.target_date,
            "task_count": total_tasks,
            "department_involvement": dept_members
        })
    return result

@router.get("/{department_id}/workload")
def get_department_workload(department_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    dept = db.query(Department).filter(Department.id == department_id, Department.organization_id == current_user.organization_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
        
    active_employees = [e for e in dept.employees if e.status == EmploymentStatus.active]
    
    baseline_capacity = len(active_employees) * 40
    total_assigned_hours = 0.0
    
    task_status_breakdown = {}
    individual_distribution = []
    
    for emp in active_employees:
        emp_hours = 0.0
        emp_pending_tasks = 0
        
        for task in emp.assigned_tasks:
            t_status = task.status.value if hasattr(task.status, 'value') else str(task.status)
            
            # Update status breakdown
            task_status_breakdown[t_status] = task_status_breakdown.get(t_status, 0) + 1
            
            if t_status not in ("completed", "cancelled"):
                hours = task.estimated_hours or 0.0
                emp_hours += hours
                total_assigned_hours += hours
                emp_pending_tasks += 1
                
        user_name = emp.user.full_name if emp.user else "Unknown"
        individual_distribution.append({
            "employee_id": emp.id,
            "name": user_name,
            "avatar_url": emp.avatar_url,
            "assigned_hours": emp_hours,
            "pending_tasks": emp_pending_tasks,
            "capacity": 40,
            "utilization_percentage": round((emp_hours / 40) * 100) if 40 > 0 else 0
        })
        
    overall_utilization = round((total_assigned_hours / baseline_capacity) * 100) if baseline_capacity > 0 else 0
    
    return {
        "capacity_overview": {
            "baseline_capacity_hours": baseline_capacity,
            "total_assigned_hours": total_assigned_hours,
            "overall_utilization_percentage": overall_utilization
        },
        "task_status_breakdown": task_status_breakdown,
        "individual_distribution": sorted(individual_distribution, key=lambda x: x["utilization_percentage"], reverse=True)
    }

@router.get("/{department_id}/activity")
def get_department_activity(department_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    dept = db.query(Department).filter(Department.id == department_id, Department.organization_id == current_user.organization_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
        
    active_employees = [e for e in dept.employees if e.status == EmploymentStatus.active]
    user_ids = [e.user_id for e in active_employees if e.user_id]
    emp_ids = [e.id for e in active_employees]
    
    # 1. Fetch recent activity feed
    recent_activities = []
    if user_ids:
        activities = db.query(TaskActivity).filter(TaskActivity.actor_id.in_(user_ids)).order_by(TaskActivity.created_at.desc()).limit(20).all()
        for act in activities:
            actor = db.query(User).filter(User.id == act.actor_id).first()
            recent_activities.append({
                "id": act.id,
                "task_id": act.task_id,
                "task_title": act.task.title if act.task else "Unknown Task",
                "actor_name": actor.full_name if actor else "Unknown",
                "event_type": act.event_type,
                "description": act.description,
                "created_at": act.created_at.isoformat() if act.created_at else None
            })
            
    # 2. Find Blockers
    blockers = []
    if emp_ids:
        # Assuming Task model has an assignees relationship as per models.py
        blocked_tasks = db.query(Task).filter(
            Task.status == "blocked",
            Task.assignees.any(Employee.id.in_(emp_ids))
        ).all()
        
        for t in blocked_tasks:
            assignee_names = [a.user.full_name for a in t.assignees if a.user]
            blockers.append({
                "task_id": t.id,
                "title": t.title,
                "project_name": t.project.name if t.project else "Unknown",
                "assignees": assignee_names,
                "due_date": t.due_date
            })
            
    # 3. Simple Velocity (completed tasks per week could be complex in SQLite vs Postgres, so keeping it simple for now by just returning recent completions)
    recent_completions = []
    if user_ids:
        completions = db.query(TaskActivity).filter(
            TaskActivity.actor_id.in_(user_ids), 
            TaskActivity.event_type == 'status_changed',
            TaskActivity.description.ilike('%completed%') # Crude filter for MVP
        ).order_by(TaskActivity.created_at.desc()).limit(10).all()
        
        for c in completions:
            recent_completions.append({
                "task_id": c.task_id,
                "completed_at": c.created_at.isoformat() if c.created_at else None
            })

    return {
        "recent_activities": recent_activities,
        "blockers": blockers,
        "recent_completions": recent_completions
    }
