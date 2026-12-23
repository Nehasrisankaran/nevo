from typing import Optional, List
from pydantic import BaseModel, ConfigDict
from datetime import date, datetime

class SkillBase(BaseModel):
    name: str

class SkillCreate(SkillBase):
    pass

class SkillResponse(SkillBase):
    id: int
    
    model_config = ConfigDict(from_attributes=True)


class InternLearningLogBase(BaseModel):
    task_name: str
    description: Optional[str] = None
    start_date: Optional[date] = None
    completion_date: Optional[date] = None
    status: str = "To Do"
    completion_percentage: int = 0
    department_id: Optional[int] = None

class InternLearningLogCreate(InternLearningLogBase):
    intern_id: int
    skills: Optional[List[str]] = None  # List of skill names to associate

class InternLearningLogUpdate(BaseModel):
    task_name: Optional[str] = None
    description: Optional[str] = None
    start_date: Optional[date] = None
    completion_date: Optional[date] = None
    status: Optional[str] = None
    completion_percentage: Optional[int] = None
    department_id: Optional[int] = None
    skills: Optional[List[str]] = None

class InternLearningLogResponse(InternLearningLogBase):
    id: int
    intern_id: int
    created_at: datetime
    updated_at: datetime
    skills: List[SkillResponse] = []
    
    model_config = ConfigDict(from_attributes=True)


class LearningMaterialBase(BaseModel):
    title: str
    file_type: Optional[str] = None
    file_url: str
    department_id: Optional[int] = None

class LearningMaterialCreate(LearningMaterialBase):
    uploaded_by: Optional[int] = None

class LearningMaterialResponse(LearningMaterialBase):
    id: int
    uploaded_by: Optional[int] = None
    created_at: datetime
    
    model_config = ConfigDict(from_attributes=True)
