from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from datetime import datetime
import traceback
from typing import Optional

from app.models.models import User, Employee
from app.performance.models.performance import (
    PerformanceReport,
    ReviewStatus,
    PerformanceReviewAudit
)

class ReviewWorkflowService:
    def __init__(self, db: Session):
        self.db = db

    def get_review_authorized(self, review_id: int, current_user: User) -> PerformanceReport:
        review = self.db.query(PerformanceReport).filter(
            PerformanceReport.id == review_id,
            PerformanceReport.organization_id == current_user.organization_id
        ).first()

        if not review:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Review not found.")

        # Auth logic
        if current_user.role in ["admin", "super_admin", "hr"]:
            return review
            
        if not current_user.employee:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No employee profile.")
            
        emp_id = current_user.employee.id
        
        # Self
        if review.employee_id == emp_id:
            return review
            
        # Manager
        review_employee = self.db.query(Employee).filter(Employee.id == review.employee_id).first()
        if review_employee and review_employee.reporting_manager_id == emp_id:
            return review
            
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to access this review.")
        
    def _create_audit(self, review_id: int, actor_id: int, action: str, prev_state: Optional[str], new_state: str):
        audit = PerformanceReviewAudit(
            report_id=review_id,
            actor_id=actor_id,
            action=action,
            previous_state=prev_state,
            new_state=new_state
        )
        self.db.add(audit)
        
    def transition_review(self, review_id: int, action: str, current_user: User) -> PerformanceReport:
        review = self.get_review_authorized(review_id, current_user)
        
        if review.status == ReviewStatus.finalized or review.status == ReviewStatus.closed:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Review is finalized/closed and cannot be transitioned.")
            
        prev_status = review.status.value
        
        if action == "open_review":
            self._verify_role(current_user, ["hr", "admin"])
            self._verify_state(review, [ReviewStatus.draft])
            review.status = ReviewStatus.open
            
        elif action == "start_self_review":
            self._verify_role(current_user, ["hr", "admin"])
            self._verify_state(review, [ReviewStatus.open])
            review.status = ReviewStatus.self_review_pending
            
        elif action == "submit_self_review":
            self._verify_self(review, current_user)
            self._verify_state(review, [ReviewStatus.self_review_pending])
            review.status = ReviewStatus.self_review_submitted
            review.self_review_submitted_at = datetime.utcnow()
            
        elif action == "start_manager_review":
            self._verify_role(current_user, ["hr", "admin", "manager"]) # Note: workflow might auto-transition here, or explicit HR step. We'll allow explicit transition.
            self._verify_state(review, [ReviewStatus.self_review_submitted])
            review.status = ReviewStatus.manager_review_pending
            
        elif action == "submit_manager_review":
            self._verify_manager(review, current_user)
            self._verify_state(review, [ReviewStatus.manager_review_pending])
            review.status = ReviewStatus.manager_review_submitted
            review.manager_review_submitted_at = datetime.utcnow()
            
        elif action == "request_employee_acknowledgement":
            self._verify_manager_or_hr(review, current_user)
            self._verify_state(review, [ReviewStatus.manager_review_submitted])
            review.status = ReviewStatus.employee_acknowledgement_pending
            
        elif action == "acknowledge_review":
            self._verify_self(review, current_user)
            self._verify_state(review, [ReviewStatus.employee_acknowledgement_pending])
            review.status = ReviewStatus.employee_acknowledged
            review.acknowledged_at = datetime.utcnow()
            
        elif action == "start_hr_review":
            self._verify_role(current_user, ["hr", "admin"])
            self._verify_state(review, [ReviewStatus.employee_acknowledged])
            review.status = ReviewStatus.hr_review_pending
            
        elif action == "finalize_review":
            self._verify_role(current_user, ["hr", "admin"])
            self._verify_state(review, [ReviewStatus.hr_review_pending])
            
            # Generate immutable snapshot
            from app.performance.services.performance_report import PerformanceReportAggregationService
            agg_service = PerformanceReportAggregationService(self.db)
            context = agg_service.get_employee_performance_context(
                current_user=current_user,
                employee_id=review.employee_id,
                start_date=review.period_start,
                end_date=review.period_end,
                report_id=review.id
            )
            
            snapshot = context.dict()
            
            if review.self_review:
                snapshot["self_review"] = {
                    "key_accomplishments": review.self_review.key_accomplishments,
                    "major_contributions": review.self_review.major_contributions,
                    "challenges_faced": review.self_review.challenges_faced,
                    "goals_achieved": review.self_review.goals_achieved,
                    "goals_not_achieved": review.self_review.goals_not_achieved,
                    "learning_development": review.self_review.learning_development,
                    "support_required": review.self_review.support_required,
                    "future_objectives": review.self_review.future_objectives,
                    "employee_comments": review.self_review.employee_comments
                }
                
            if review.manager_review:
                snapshot["manager_review"] = {
                    "strengths": review.manager_review.strengths,
                    "areas_for_improvement": review.manager_review.areas_for_improvement,
                    "performance_comments": review.manager_review.performance_comments,
                    "goal_assessment": review.manager_review.goal_assessment,
                    "development_recommendations": review.manager_review.development_recommendations,
                    "recommended_objectives": review.manager_review.recommended_objectives,
                    "manager_rating": review.manager_review.manager_rating,
                    "ai_draft": review.manager_review.ai_draft
                }
                
            review.finalized_snapshot_payload = snapshot
            
            review.status = ReviewStatus.finalized
            review.finalized_at = datetime.utcnow()
            if current_user.employee:
                review.finalized_by_id = current_user.employee.id
                
        elif action == "close_review":
            self._verify_role(current_user, ["hr", "admin"])
            self._verify_state(review, [ReviewStatus.finalized])
            review.status = ReviewStatus.closed
            
        else:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid action: {action}")
            
        new_status = review.status.value
        
        self._create_audit(review.id, current_user.id, action, prev_status, new_status)
        
        try:
            self.db.commit()
            self.db.refresh(review)
            return review
        except Exception as e:
            self.db.rollback()
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to transition review")
            
    def _verify_role(self, current_user: User, allowed_roles: list):
        if current_user.role not in allowed_roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this action.")
            
    def _verify_state(self, review: PerformanceReport, allowed_states: list):
        if review.status not in allowed_states:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Invalid transition from state {review.status.value}.")
            
    def _verify_self(self, review: PerformanceReport, current_user: User):
        if not current_user.employee or review.employee_id != current_user.employee.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the employee can perform this action.")
            
    def _verify_manager(self, review: PerformanceReport, current_user: User):
        if not current_user.employee:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No employee profile.")
        
        emp_id = current_user.employee.id
        review_employee = self.db.query(Employee).filter(Employee.id == review.employee_id).first()
        if not review_employee or review_employee.reporting_manager_id != emp_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the manager can perform this action.")
            
    def _verify_manager_or_hr(self, review: PerformanceReport, current_user: User):
        if current_user.role in ["hr", "admin"]:
            return
        self._verify_manager(review, current_user)
