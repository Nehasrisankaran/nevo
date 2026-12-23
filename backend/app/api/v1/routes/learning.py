from datetime import datetime
from typing import List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status, Body, File, UploadFile, Form
from sqlalchemy.orm import Session
import csv
import os
import uuid
import shutil

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.models import User, Employee, InternLearningLog, LearningMaterial, Skill
from app.schemas import schemas

router = APIRouter()

def _get_employee_for_user(db: Session, user: User) -> Employee:
    emp = db.query(Employee).filter(Employee.user_id == user.id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="No employee profile linked to this user")
    return emp

@router.get("/logs", response_model=List[schemas.InternLearningLogRead])
def get_learning_logs(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    role_val = (current_user.role.value if hasattr(current_user.role, 'value') else str(current_user.role)).lower()
    emp = db.query(Employee).filter(Employee.user_id == current_user.id).first()
    
    # Admins, managers, HR, and team leads view all intern logs; Interns and employees view their own logs
    if role_val in ("admin", "super_admin", "manager", "team_lead", "hr"):
        logs = db.query(InternLearningLog).order_by(InternLearningLog.start_date.desc()).all()
    elif emp:
        logs = db.query(InternLearningLog).filter(InternLearningLog.intern_id == emp.id).order_by(InternLearningLog.start_date.desc()).all()
    else:
        logs = []
        
    result = []
    for log in logs:
        setattr(log, "intern_name", log.intern.user.full_name if (log.intern and log.intern.user) else None)
        result.append(log)
        
    return result

@router.post("/logs", response_model=schemas.InternLearningLogRead, status_code=status.HTTP_201_CREATED)
def create_learning_log(
    payload: schemas.InternLearningLogCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    role_val = (current_user.role.value if hasattr(current_user.role, 'value') else str(current_user.role)).lower()
    
    # Admins, managers, and HR have view-only access
    if role_val in ("admin", "super_admin", "manager", "team_lead", "hr"):
        raise HTTPException(
            status_code=403,
            detail="Admins, managers, and HR have view-only access. Interns self-report and add their learning."
        )
        
    emp = db.query(Employee).filter(Employee.user_id == current_user.id).first()
    if not emp:
        raise HTTPException(status_code=403, detail="No linked employee profile found for this user")
        
    team_val = payload.team_involved or (emp.teams[0].name if emp.teams else "General")

    new_log = InternLearningLog(
        intern_id=emp.id,
        department_id=payload.department_id or emp.department_id,
        task_name=payload.task_name or "Learning",
        description=payload.description,
        project_name=payload.project_name,
        team_involved=team_val,
        start_date=payload.start_date,
        completion_date=payload.completion_date,
        status=payload.status or "To Do",
        completion_percentage=payload.completion_percentage or 0
    )
    
    if payload.skill_names:
        for name in payload.skill_names:
            skill = db.query(Skill).filter(Skill.name == name).first()
            if not skill:
                skill = Skill(name=name)
                db.add(skill)
            new_log.skills.append(skill)

    db.add(new_log)
    db.commit()
    db.refresh(new_log)
    setattr(new_log, "intern_name", new_log.intern.user.full_name if (new_log.intern and new_log.intern.user) else None)
    return new_log

@router.put("/logs/{log_id}", response_model=schemas.InternLearningLogRead)
def update_learning_log(
    log_id: int,
    payload: schemas.InternLearningLogUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    log = db.query(InternLearningLog).filter(InternLearningLog.id == log_id).first()
    if not log:
        raise HTTPException(status_code=404, detail="Log not found")
        
    role_val = (current_user.role.value if hasattr(current_user.role, 'value') else str(current_user.role)).lower()
    
    # Admins, managers, and HR CANNOT edit! They only view the learning
    if role_val in ("admin", "super_admin", "manager", "team_lead", "hr"):
        raise HTTPException(
            status_code=403,
            detail="Admins, managers, and HR have view-only access. Only interns can edit their learning details."
        )

    emp = db.query(Employee).filter(Employee.user_id == current_user.id).first()
    # Interns can only edit their own logs
    if not emp or log.intern_id != emp.id:
        raise HTTPException(status_code=403, detail="You can only edit your own learning tasks.")

    for field, value in payload.dict(exclude_unset=True).items():
        if field == "skill_names":
            continue
        setattr(log, field, value)

    if payload.skill_names is not None:
        log.skills.clear()
        for name in payload.skill_names:
            skill = db.query(Skill).filter(Skill.name == name).first()
            if not skill:
                skill = Skill(name=name)
                db.add(skill)
            log.skills.append(skill)
            
    db.commit()
    db.refresh(log)
    setattr(log, "intern_name", log.intern.user.full_name if (log.intern and log.intern.user) else None)
    return log

@router.delete("/logs/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_learning_log(
    log_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    log = db.query(InternLearningLog).filter(InternLearningLog.id == log_id).first()
    if not log:
        raise HTTPException(status_code=404, detail="Log not found")

    role_val = (current_user.role.value if hasattr(current_user.role, 'value') else str(current_user.role)).lower()
    
    emp = db.query(Employee).filter(Employee.user_id == current_user.id).first()
    is_owner = emp and log.intern_id == emp.id
    is_admin = role_val in ("admin", "super_admin")

    if not is_owner and not is_admin:
        raise HTTPException(
            status_code=403,
            detail="You can only delete your own learning tasks."
        )

    db.delete(log)
    db.commit()
    return None

@router.get("/materials", response_model=List[schemas.LearningMaterialRead])
def get_learning_materials(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    # All authenticated users (interns, employees, leads, admins) have full access to learning materials
    return db.query(LearningMaterial).order_by(LearningMaterial.created_at.desc()).all()

@router.post("/materials", response_model=schemas.LearningMaterialRead, status_code=status.HTTP_201_CREATED)
def create_learning_material(
    title: str = Form(...),
    file_type: str = Form(None),
    department_id: int = Form(None),
    file_url: str = Form(None),
    file: UploadFile = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    role_val = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role
    if role_val not in ("admin", "super_admin", "manager", "team_lead"):
        raise HTTPException(status_code=403, detail="Not authorized to upload materials")

    final_url = file_url
    if file and file.filename:
        ext = os.path.splitext(file.filename)[1]
        filename = f"{uuid.uuid4().hex}{ext}"
        filepath = os.path.join("uploads", "materials", filename)
        with open(filepath, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        final_url = f"/uploads/materials/{filename}"

    if not final_url:
        raise HTTPException(status_code=400, detail="Must provide either a file_url or upload a file.")

    material = LearningMaterial(
        title=title,
        file_type=file_type,
        file_url=final_url,
        department_id=department_id,
        uploaded_by=current_user.id
    )
    
    db.add(material)
    db.commit()
    db.refresh(material)
    return material

@router.put("/materials/{material_id}", response_model=schemas.LearningMaterialRead)
def update_learning_material(
    material_id: int,
    title: str = Form(None),
    file_type: str = Form(None),
    file_url: str = Form(None),
    file: UploadFile = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    material = db.query(LearningMaterial).filter(LearningMaterial.id == material_id).first()
    if not material:
        raise HTTPException(status_code=404, detail="Material not found")

    role_val = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role
    if role_val not in ("admin", "super_admin", "manager") and material.uploaded_by != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to edit this material")

    if title is not None:
        material.title = title
    if file_type is not None:
        material.file_type = file_type
        
    final_url = file_url
    if file and file.filename:
        ext = os.path.splitext(file.filename)[1]
        filename = f"{uuid.uuid4().hex}{ext}"
        filepath = os.path.join("uploads", "materials", filename)
        with open(filepath, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        final_url = f"/uploads/materials/{filename}"

    if final_url is not None:
        material.file_url = final_url

    db.commit()
    db.refresh(material)
    return material

@router.delete("/materials/{material_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_learning_material(
    material_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    material = db.query(LearningMaterial).filter(LearningMaterial.id == material_id).first()
    if not material:
        raise HTTPException(status_code=404, detail="Material not found")

    role_val = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role
    if role_val not in ("admin", "super_admin", "manager", "team_lead") and material.uploaded_by != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to delete this material")

    db.delete(material)
    db.commit()
    return None


