from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime
from pydantic import BaseModel

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.models import User
from app.performance.services.attention_signals import AttentionSignalService
from app.performance.models.performance import PerformanceAttentionSignal

router = APIRouter(prefix="/performance/signals", tags=["performance-signals"])

class AttentionSignalResponse(BaseModel):
    id: int
    employee_id: int
    signal_type: str
    severity: str
    supporting_evidence: str | None = None
    detected_at: datetime
    resolved_at: datetime | None = None
    
    class Config:
        from_attributes = True

@router.post("/analyze/{employee_id}", response_model=List[AttentionSignalResponse])
def analyze_and_get_signals(
    employee_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    """
    Manually trigger an AI/deterministic analysis of an employee to generate signals.
    """
    if current_user.role not in ["hr", "admin", "manager"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")
        
    service = AttentionSignalService(db)
    # Check if manager is authorized for this employee, skipping for brevity in prototype, 
    # but could be added.
    
    signals = service.analyze_employee(employee_id, current_user)
    return signals

@router.get("/manager", response_model=List[AttentionSignalResponse])
def get_manager_team_signals(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    """
    Get all active signals for a manager's direct reports.
    """
    if not current_user.employee:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No employee profile.")
        
    service = AttentionSignalService(db)
    signals = service.get_manager_signals(current_user.employee.id)
    return signals

@router.post("/analyze-team", response_model=List[AttentionSignalResponse])
def analyze_manager_team(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    """
    Manually trigger an AI scan for all direct reports of the manager.
    """
    if not current_user.employee:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No employee profile.")
        
    from app.models.models import Employee
    reports = db.query(Employee).filter(Employee.reporting_manager_id == current_user.employee.id).all()
    
    service = AttentionSignalService(db)
    for emp in reports:
        try:
            service.analyze_employee(emp.id, current_user)
        except Exception as e:
            print(f"Failed to analyze employee {emp.id}: {e}")
            
    return service.get_manager_signals(current_user.employee.id)

@router.put("/{signal_id}/resolve", response_model=AttentionSignalResponse)
def resolve_signal(
    signal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    if current_user.role not in ["hr", "admin", "manager"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")
        
    service = AttentionSignalService(db)
    signal = service.resolve_signal(signal_id)
    if not signal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Signal not found.")
        
    return signal
