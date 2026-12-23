from pydantic import BaseModel
from typing import Optional
from datetime import datetime

class EmployeeSelfReviewBase(BaseModel):
    key_accomplishments: Optional[str] = None
    major_contributions: Optional[str] = None
    challenges_faced: Optional[str] = None
    goals_achieved: Optional[str] = None
    goals_not_achieved: Optional[str] = None
    learning_development: Optional[str] = None
    support_required: Optional[str] = None
    future_objectives: Optional[str] = None
    employee_comments: Optional[str] = None

class EmployeeSelfReviewResponse(EmployeeSelfReviewBase):
    id: int
    report_id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

class EmployeeSelfReviewUpdate(EmployeeSelfReviewBase):
    pass

class ManagerPerformanceReviewBase(BaseModel):
    strengths: Optional[str] = None
    areas_for_improvement: Optional[str] = None
    performance_comments: Optional[str] = None
    goal_assessment: Optional[str] = None
    development_recommendations: Optional[str] = None
    recommended_objectives: Optional[str] = None
    manager_rating: Optional[float] = None

class ManagerPerformanceReviewResponse(ManagerPerformanceReviewBase):
    id: int
    report_id: int
    ai_draft: Optional[dict] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

class ManagerPerformanceReviewUpdate(ManagerPerformanceReviewBase):
    pass

class EmployeeAcknowledgementRequest(BaseModel):
    comment: Optional[str] = None

class PerformanceReviewAuditResponse(BaseModel):
    id: int
    report_id: int
    actor_id: int
    action: str
    previous_state: Optional[str] = None
    new_state: Optional[str] = None
    metadata_payload: Optional[dict] = None
    created_at: datetime
    
    class Config:
        from_attributes = True
