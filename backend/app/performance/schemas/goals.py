# pyrefly: ignore [missing-import]
from pydantic import BaseModel, Field, root_validator
from typing import Optional, List
from datetime import date, datetime
from app.performance.models.performance import GoalLevel, GoalStatus

# ────────────────────────────────────────────────
# GOAL DTOs
# ────────────────────────────────────────────────

class GoalBase(BaseModel):
    title: str = Field(..., max_length=500)
    description: Optional[str] = None
    goal_level: GoalLevel
    
    review_period: Optional[str] = None
    start_date: Optional[date] = None
    target_date: Optional[date] = None
    
    target_value: Optional[float] = None
    unit: Optional[str] = None
    weight: Optional[float] = Field(None, ge=0, le=100)
    
    @root_validator(skip_on_failure=True)
    def check_dates(cls, values):
        start_date = values.get('start_date')
        target_date = values.get('target_date')
        if start_date and target_date and target_date < start_date:
            raise ValueError('target_date must be greater than or equal to start_date')
        return values


class GoalCreate(GoalBase):
    department_id: Optional[int] = None
    owner_id: Optional[int] = None
    parent_goal_id: Optional[int] = None

    @root_validator(skip_on_failure=True)
    def check_ownership(cls, values):
        level = values.get('goal_level')
        owner_id = values.get('owner_id')
        dept_id = values.get('department_id')
        
        if level == GoalLevel.individual and not owner_id:
            raise ValueError('individual goal must have an owner_id')
        if level == GoalLevel.department and not dept_id:
            raise ValueError('department goal must have a department_id')
        return values


class GoalUpdate(BaseModel):
    title: Optional[str] = Field(None, max_length=500)
    description: Optional[str] = None
    review_period: Optional[str] = None
    start_date: Optional[date] = None
    target_date: Optional[date] = None
    target_value: Optional[float] = None
    unit: Optional[str] = None
    weight: Optional[float] = Field(None, ge=0, le=100)
    
    @root_validator(skip_on_failure=True)
    def check_dates(cls, values):
        start_date = values.get('start_date')
        target_date = values.get('target_date')
        if start_date and target_date and target_date < start_date:
            raise ValueError('target_date must be greater than or equal to start_date')
        return values


class GoalProgressUpdate(BaseModel):
    current_value: float
    status: Optional[GoalStatus] = None


class GoalStatusUpdate(BaseModel):
    status: GoalStatus


class GoalResponse(GoalBase):
    id: int
    organization_id: int
    department_id: Optional[int]
    owner_id: Optional[int]
    parent_goal_id: Optional[int]
    
    current_value: float
    status: GoalStatus
    created_by_id: Optional[int]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# ────────────────────────────────────────────────
# GOAL ALIGNMENT DTOs
# ────────────────────────────────────────────────

class GoalAlignmentCreate(BaseModel):
    parent_goal_id: int
    expected_contribution: Optional[str] = None
    alignment_weight: Optional[float] = Field(None, ge=0, le=100)


class GoalAlignmentResponse(BaseModel):
    id: int
    child_goal_id: int
    parent_goal_id: int
    expected_contribution: Optional[str]
    alignment_weight: Optional[float]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
