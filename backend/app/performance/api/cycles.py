from fastapi import APIRouter, Depends, status, HTTPException
from sqlalchemy.orm import Session
from typing import List
from pydantic import BaseModel

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.models import User, Employee
from app.performance.models.performance import PerformanceReviewCycle, PerformanceReport, ReviewCycleStatus, ReviewStatus
from app.performance.schemas.cycles import ReviewCycleCreate, ReviewCycleResponse, ReportStartResponse
from app.performance.services.cycles import PerformanceCycleService

router = APIRouter(prefix="/performance/review-cycles", tags=["performance-review-cycles"])

def check_admin_hr(user: User):
    if user.role not in ["admin", "super_admin", "hr", "ceo"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only HR or Admin can manage review cycles.")

@router.post("", response_model=ReviewCycleResponse, status_code=status.HTTP_201_CREATED)
def create_review_cycle(
    cycle_in: ReviewCycleCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    check_admin_hr(current_user)

    cycle = PerformanceReviewCycle(
        organization_id=current_user.organization_id,
        name=cycle_in.name,
        review_type=cycle_in.review_type,
        period_start=cycle_in.period_start,
        period_end=cycle_in.period_end,
        self_review_deadline=cycle_in.self_review_deadline,
        manager_review_deadline=cycle_in.manager_review_deadline,
        status=ReviewCycleStatus.open
    )
    db.add(cycle)
    db.commit()
    db.refresh(cycle)
    return cycle

@router.get("", response_model=List[ReviewCycleResponse])
def get_review_cycles(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    check_admin_hr(current_user)
    cycles = db.query(PerformanceReviewCycle).filter(
        PerformanceReviewCycle.organization_id == current_user.organization_id
    ).order_by(PerformanceReviewCycle.created_at.desc()).all()
    return cycles

@router.post("/{cycle_id}/employees/{employee_id}/start", response_model=ReportStartResponse)
def start_employee_review(
    cycle_id: int,
    employee_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    check_admin_hr(current_user)

    service = PerformanceCycleService(db)
    report = service.start_employee_review(cycle_id, employee_id, current_user)
    
    emp = db.query(Employee).filter(Employee.id == employee_id).first()
    if emp and emp.user_id:
        from app.models.notification import Notification, NotificationType
        notif = Notification(
            user_id=emp.user_id,
            title="Performance Review Started",
            message="Your performance review cycle has been started. Please submit your self-review.",
            type=NotificationType.system,
            related_entity_id=report.id,
            related_entity_type="performance_review"
        )
        db.add(notif)
        db.commit()

    return ReportStartResponse(
        report_id=report.id,
        cycle_id=cycle_id,
        employee_id=employee_id,
        status=report.status.value,
        message="Review successfully started."
    )

class CycleReportListItem(BaseModel):
    id: int
    employee_name: str
    employee_email: str
    status: str
    
    class Config:
        from_attributes = True

@router.get("/{cycle_id}/reports", response_model=List[CycleReportListItem])
def get_cycle_reports(
    cycle_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    # Depending on role, show all or show just subordinates
    # For now, let's allow managers/admins to see reports for a cycle
    
    from app.performance.models.performance import PerformanceReport
    from app.models.models import Employee
    
    reports = db.query(PerformanceReport).filter(PerformanceReport.cycle_id == cycle_id).all()
    
    result = []
    for r in reports:
        employee = db.query(Employee).filter(Employee.id == r.employee_id).first()
        if employee and employee.user:
            result.append(CycleReportListItem(
                id=r.id,
                employee_name=employee.user.full_name,
                employee_email=employee.user.email,
                status=r.status.value
            ))
            
    return result
