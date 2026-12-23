from sqlalchemy.orm import Session
from datetime import date
from fastapi import HTTPException, status
from app.models.models import User, Employee
from app.performance.models.performance import PerformanceReviewCycle, PerformanceReport, ReviewCycleStatus, ReviewStatus

class PerformanceCycleService:
    def __init__(self, db: Session):
        self.db = db

    def start_employee_review(self, cycle_id: int, employee_id: int, current_user: User) -> PerformanceReport:
        # Validate cycle
        cycle = self.db.query(PerformanceReviewCycle).filter(
            PerformanceReviewCycle.id == cycle_id,
            PerformanceReviewCycle.organization_id == current_user.organization_id
        ).first()
        if not cycle:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Review cycle not found")

        # Validate employee
        employee = self.db.query(Employee).filter(
            Employee.id == employee_id,
            Employee.organization_id == current_user.organization_id
        ).first()
        if not employee:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")

        # Prevent duplicate
        existing_report = self.db.query(PerformanceReport).filter(
            PerformanceReport.employee_id == employee_id,
            PerformanceReport.cycle_id == cycle_id
        ).first()
        if existing_report:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A review report already exists for this employee in this cycle.")

        # Create report
        report = PerformanceReport(
            organization_id=current_user.organization_id,
            employee_id=employee_id,
            cycle_id=cycle_id,
            review_period=cycle.name,
            period_start=cycle.period_start,
            period_end=cycle.period_end,
            status=ReviewStatus.self_review_pending
        )
        self.db.add(report)
        self.db.commit()
        self.db.refresh(report)
        return report
