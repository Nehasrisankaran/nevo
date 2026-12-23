from pydantic import BaseModel
from typing import Optional, List
from datetime import date, datetime

class ReviewCycleCreate(BaseModel):
    name: str
    review_type: str = "Annual"
    period_start: date
    period_end: date
    self_review_deadline: Optional[date] = None
    manager_review_deadline: Optional[date] = None
    acknowledgement_deadline: Optional[date] = None

class ReviewCycleResponse(ReviewCycleCreate):
    id: int
    organization_id: int
    status: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

class ReportStartResponse(BaseModel):
    report_id: int
    cycle_id: int
    employee_id: int
    status: str
    message: str
