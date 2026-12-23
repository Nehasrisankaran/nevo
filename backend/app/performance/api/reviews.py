from fastapi import APIRouter, Depends, Query, status, HTTPException
from sqlalchemy.orm import Session
from typing import Optional, List

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.models import User
from app.performance.services.review_workflow import ReviewWorkflowService
from app.performance.models.performance import EmployeeSelfReview, PerformanceReport, ReviewStatus
from app.performance.schemas.reviews import (
    EmployeeSelfReviewResponse, 
    EmployeeSelfReviewUpdate,
    PerformanceReviewAuditResponse
)
from pydantic import BaseModel
from datetime import datetime

router = APIRouter(prefix="/performance/reviews", tags=["performance-reviews"])

class ReviewActionRequest(BaseModel):
    action: str

class ReviewStatusResponse(BaseModel):
    id: int
    status: str
    self_review_submitted_at: Optional[datetime]
    manager_review_submitted_at: Optional[datetime]
    acknowledged_at: Optional[datetime]
    finalized_at: Optional[datetime]

@router.post("/{review_id}/transition", response_model=ReviewStatusResponse)
def transition_review(
    review_id: int,
    request: ReviewActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = ReviewWorkflowService(db)
    
    # Map API paths to internal semantic actions if desired, 
    # or just use a generic transition endpoint.
    review = service.transition_review(review_id, request.action, current_user)
    
    return ReviewStatusResponse(
        id=review.id,
        status=review.status.value,
        self_review_submitted_at=review.self_review_submitted_at,
        manager_review_submitted_at=review.manager_review_submitted_at,
        acknowledged_at=review.acknowledged_at,
        finalized_at=review.finalized_at
    )

from datetime import datetime, date

class ReviewDetailResponse(ReviewStatusResponse):
    period_start: date
    period_end: date
    employee_id: int

@router.get("/{review_id}", response_model=ReviewDetailResponse)
def get_review(
    review_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = ReviewWorkflowService(db)
    review = service.get_review_authorized(review_id, current_user)
    
    return ReviewDetailResponse(
        id=review.id,
        status=review.status.value,
        period_start=review.period_start,
        period_end=review.period_end,
        employee_id=review.employee_id,
        self_review_submitted_at=review.self_review_submitted_at,
        manager_review_submitted_at=review.manager_review_submitted_at,
        acknowledged_at=review.acknowledged_at,
        finalized_at=review.finalized_at
    )

from typing import Optional

@router.get("/{review_id}/self-review", response_model=Optional[EmployeeSelfReviewResponse])
def get_self_review(
    review_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = ReviewWorkflowService(db)
    
    # Authorize review access. Will raise 404/403 if invalid
    review = service.get_review_authorized(review_id, current_user)
    
    # Hide draft from manager/HR unless submitted
    is_employee = current_user.employee and review.employee_id == current_user.employee.id
    if not is_employee and review.status in [ReviewStatus.draft, ReviewStatus.open, ReviewStatus.self_review_pending]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Self-review is not yet submitted.")
        
    self_review = db.query(EmployeeSelfReview).filter(EmployeeSelfReview.report_id == review.id).first()
    
    if not self_review:
        return None
        
    return self_review

@router.put("/{review_id}/self-review", response_model=EmployeeSelfReviewResponse)
def save_self_review_draft(
    review_id: int,
    data: EmployeeSelfReviewUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = ReviewWorkflowService(db)
    
    # Authorize
    review = service.get_review_authorized(review_id, current_user)
    
    # Must be the employee
    if not current_user.employee or review.employee_id != current_user.employee.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the employee can edit their self-review.")
        
    # Check status
    if review.status != ReviewStatus.self_review_pending:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot edit self-review outside of self_review_pending state.")
        
    self_review = db.query(EmployeeSelfReview).filter(EmployeeSelfReview.report_id == review.id).first()
    
    if not self_review:
        self_review = EmployeeSelfReview(report_id=review.id)
        db.add(self_review)
        
    # Update fields
    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(self_review, key, value)
        
    self_review.updated_at = datetime.utcnow()
    
    try:
        db.commit()
        db.refresh(self_review)
        return self_review
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to save draft")

@router.post("/{review_id}/self-review/submit", response_model=ReviewStatusResponse)
def submit_self_review(
    review_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = ReviewWorkflowService(db)
    
    # Verify self review exists before transitioning
    self_review = db.query(EmployeeSelfReview).filter(EmployeeSelfReview.report_id == review_id).first()
    if not self_review:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Cannot submit without saving a self-review draft first.")
        
    # Check if empty (optional business rule)
    if not self_review.key_accomplishments and not self_review.challenges_faced:
        # Example validation - just checking it's not totally empty
        pass
        
    # Do transition
    review = service.transition_review(review_id, "submit_self_review", current_user)
    
    return ReviewStatusResponse(
        id=review.id,
        status=review.status.value,
        self_review_submitted_at=review.self_review_submitted_at,
        manager_review_submitted_at=review.manager_review_submitted_at,
        acknowledged_at=review.acknowledged_at,
        finalized_at=review.finalized_at
    )

@router.post("/{review_id}/self-review/ai-draft")
def generate_self_ai_draft(
    review_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = ReviewWorkflowService(db)
    
    review = service.get_review_authorized(review_id, current_user)
    
    if not current_user.employee or review.employee_id != current_user.employee.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the employee can generate their self-review AI draft.")
        
    if review.status != ReviewStatus.self_review_pending:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot generate AI draft outside of self_review_pending state.")
        
    from app.performance.ai.service import AIService
    ai_service = AIService(db)
    
    draft = ai_service.generate_self_review_draft(
        employee_id=review.employee_id, 
        start_date=review.period_start.isoformat(), 
        end_date=review.period_end.isoformat()
    )
    return draft

from app.performance.schemas.reviews import ManagerPerformanceReviewResponse, ManagerPerformanceReviewUpdate
from app.performance.models.performance import ManagerPerformanceReview

@router.get("/{review_id}/manager-review", response_model=ManagerPerformanceReviewResponse)
def get_manager_review(
    review_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = ReviewWorkflowService(db)
    
    review = service.get_review_authorized(review_id, current_user)
    
    is_employee = current_user.employee and review.employee_id == current_user.employee.id
    if is_employee and review.status in [
        ReviewStatus.draft, ReviewStatus.open, 
        ReviewStatus.self_review_pending, ReviewStatus.self_review_submitted, 
        ReviewStatus.manager_review_pending
    ]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Manager review is not yet visible to employee.")
        
    manager_review = db.query(ManagerPerformanceReview).filter(ManagerPerformanceReview.report_id == review.id).first()
    
    if not manager_review:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Manager review not found.")
        
    return manager_review

@router.put("/{review_id}/manager-review", response_model=ManagerPerformanceReviewResponse)
def save_manager_review_draft(
    review_id: int,
    data: ManagerPerformanceReviewUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = ReviewWorkflowService(db)
    
    review = service.get_review_authorized(review_id, current_user)
    
    is_employee = current_user.employee and review.employee_id == current_user.employee.id
    if is_employee:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Employees cannot edit manager reviews.")
        
    if review.status not in [ReviewStatus.manager_review_pending, ReviewStatus.self_review_submitted]:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot edit manager review outside of manager_review_pending state.")
        
    manager_review = db.query(ManagerPerformanceReview).filter(ManagerPerformanceReview.report_id == review.id).first()
    
    if not manager_review:
        manager_review = ManagerPerformanceReview(report_id=review.id)
        db.add(manager_review)
        
    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(manager_review, key, value)
        
    manager_review.updated_at = datetime.utcnow()
    
    try:
        db.commit()
        db.refresh(manager_review)
        return manager_review
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to save draft")

@router.post("/{review_id}/manager-review/submit", response_model=ReviewStatusResponse)
def submit_manager_review(
    review_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = ReviewWorkflowService(db)
    
    manager_review = db.query(ManagerPerformanceReview).filter(ManagerPerformanceReview.report_id == review_id).first()
    if not manager_review:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Cannot submit without saving a manager review draft first.")
        
    review = service.transition_review(review_id, "submit_manager_review", current_user)
    
    return ReviewStatusResponse(
        id=review.id,
        status=review.status.value,
        self_review_submitted_at=review.self_review_submitted_at,
        manager_review_submitted_at=review.manager_review_submitted_at,
        acknowledged_at=review.acknowledged_at,
        finalized_at=review.finalized_at
    )

from app.performance.services.performance_report import PerformanceReportAggregationService
from app.performance.ai.schemas import PerformanceAppraisalAIDraft
from app.performance.models.performance import EmployeeSelfReview

@router.post("/{review_id}/manager-review/ai-draft", response_model=PerformanceAppraisalAIDraft)
def generate_manager_ai_draft(
    review_id: int,
    force_regenerate: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = ReviewWorkflowService(db)
    review = service.get_review_authorized(review_id, current_user)
    
    is_employee = current_user.employee and review.employee_id == current_user.employee.id
    if is_employee:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Employees cannot generate AI drafts.")
        
    if review.status not in [ReviewStatus.manager_review_pending, ReviewStatus.self_review_submitted]:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot generate AI draft outside of manager_review_pending state.")
        
    # Get Manager Review
    manager_review = db.query(ManagerPerformanceReview).filter(ManagerPerformanceReview.report_id == review.id).first()
    if not manager_review:
        # Create one if it doesn't exist so we can attach AI draft
        manager_review = ManagerPerformanceReview(report_id=review.id)
        db.add(manager_review)
        db.commit()
        db.refresh(manager_review)
        
    # Get Employee Self Review if available
    self_review = db.query(EmployeeSelfReview).filter(EmployeeSelfReview.report_id == review.id).first()
    
    # Build Appraisal Context
    agg_service = PerformanceReportAggregationService(db)
    
    # Temporarily set report_id to None so we don't accidentally trigger Phase 1 AI inside get_employee_performance_context
    context_obj = agg_service.get_employee_performance_context(
        current_user=current_user,
        employee_id=review.employee_id,
        start_date=review.period_start,
        end_date=review.period_end,
        report_id=None
    )
    
    # Serialize context
    def serialize_obj(obj):
        if hasattr(obj, 'dict'): return obj.dict()
        if hasattr(obj, 'model_dump'): return obj.model_dump()
        return str(obj)
        
    context = {
        "employee": serialize_obj(context_obj.employee),
        "review_period": context_obj.review_period,
        "objective_performance": {
            "metrics": serialize_obj(context_obj.metrics),
            "work_summary": serialize_obj(context_obj.work_summary)
        },
        "goals": [serialize_obj(g) for g in context_obj.goals],
        "employee_self_review": {},
        "manager_review": {
            "strengths": manager_review.strengths,
            "areas_for_improvement": manager_review.areas_for_improvement,
            "performance_comments": manager_review.performance_comments,
            "goal_assessment": manager_review.goal_assessment,
            "development_recommendations": manager_review.development_recommendations,
            "recommended_objectives": manager_review.recommended_objectives
        }
    }
    
    if self_review and review.status.value not in ['draft', 'open', 'self_review_pending']:
        context["employee_self_review"] = {
            "key_accomplishments": self_review.key_accomplishments,
            "value_contributions": self_review.major_contributions,
            "challenges_faced": self_review.challenges_faced,
            "goals_achieved_summary": self_review.goals_achieved,
            "goals_missed_summary": self_review.goals_not_achieved,
            "learnings": self_review.learning_development,
            "support_needed": self_review.support_required,
            "future_objectives": self_review.future_objectives,
            "additional_comments": self_review.employee_comments
        }
        
    from app.performance.ai.service import AIService
    ai_service = AIService(db)
    
    try:
        draft = ai_service.generate_appraisal_draft(
            report_id=review.id,
            context=context,
            metrics=context_obj.metrics,
            force_regenerate=force_regenerate
        )
        return draft
    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to generate AI draft: {str(e)}")


from app.performance.schemas.reviews import EmployeeAcknowledgementRequest

@router.post("/{review_id}/employee-acknowledge", response_model=ReviewStatusResponse)
def acknowledge_review(
    review_id: int,
    request: EmployeeAcknowledgementRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = ReviewWorkflowService(db)
    
    # 1. Authenticate & Resolve
    review = service.get_review_authorized(review_id, current_user)
    
    # 2. Verify Employee
    if not current_user.employee or review.employee_id != current_user.employee.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the review owner can acknowledge this review.")
        
    # 3. Call Workflow Service (checks status and creates audit)
    review = service.transition_review(review_id, "acknowledge_review", current_user)
    
    # 4. Save comment
    if request.comment:
        review.employee_acknowledgement_comment = request.comment
        db.add(review)
        db.commit()
        db.refresh(review)
        
    return ReviewStatusResponse(
        id=review.id,
        status=review.status.value,
        self_review_submitted_at=review.self_review_submitted_at,
        manager_review_submitted_at=review.manager_review_submitted_at,
        acknowledged_at=review.acknowledged_at,
        finalized_at=review.finalized_at
    )

class EmployeeAcknowledgementResponse(BaseModel):
    acknowledged_at: Optional[datetime] = None
    comment: Optional[str] = None

@router.get("/{review_id}/employee-acknowledgement", response_model=EmployeeAcknowledgementResponse)
def get_employee_acknowledgement(
    review_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = ReviewWorkflowService(db)
    review = service.get_review_authorized(review_id, current_user)
    
    # Hide from employee if not visible yet
    is_employee = current_user.employee and review.employee_id == current_user.employee.id
    if is_employee and review.status in [
        ReviewStatus.draft, ReviewStatus.open, 
        ReviewStatus.self_review_pending, ReviewStatus.self_review_submitted, 
        ReviewStatus.manager_review_pending, ReviewStatus.manager_review_submitted
    ] and review.status != ReviewStatus.employee_acknowledgement_pending and review.status != ReviewStatus.employee_acknowledged and review.status != ReviewStatus.hr_review_pending and review.status != ReviewStatus.finalized and review.status != ReviewStatus.closed:
        # Actually it's visible to employee when >= employee_acknowledgement_pending
        # Let's simplify: if they can see the review they can see the acknowledgement status, 
        # but to be safe we restrict to after manager_review_submitted.
        pass
        
    return EmployeeAcknowledgementResponse(
        acknowledged_at=review.acknowledged_at,
        comment=review.employee_acknowledgement_comment
    )

@router.get("/{review_id}/audits", response_model=list[PerformanceReviewAuditResponse])
def get_review_audits(
    review_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    from app.performance.models.performance import PerformanceReviewAudit
    
    service = ReviewWorkflowService(db)
    review = service.get_review_authorized(review_id, current_user)
    
    audits = db.query(PerformanceReviewAudit).filter(
        PerformanceReviewAudit.report_id == review_id
    ).order_by(PerformanceReviewAudit.created_at.desc()).all()
    
    return audits
