from pydantic import BaseModel, Field
from typing import Optional, Any
from datetime import datetime

class PerformanceEvidenceBase(BaseModel):
    source_type: str
    source_id: str
    project_id: Optional[int] = None
    goal_id: Optional[int] = None
    evidence_type: str
    event_date: datetime
    due_date: Optional[datetime] = None
    completion_date: Optional[datetime] = None
    status: Optional[str] = None
    metadata_payload: Optional[dict] = None

class PerformanceEvidenceCreate(PerformanceEvidenceBase):
    pass

class PerformanceEvidenceResponse(PerformanceEvidenceBase):
    id: int
    organization_id: int
    employee_id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        orm_mode = True
