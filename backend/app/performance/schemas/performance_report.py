from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
from app.performance.schemas.goals import GoalResponse, GoalAlignmentResponse
from app.performance.schemas.metrics import EmployeeMetricsSnapshot
from app.performance.ai.schemas import PerformanceAIAnalysis
from typing import Any

class WorkSummary(BaseModel):
    completed_tasks: int
    in_progress_tasks: int
    pending_tasks: int
    delayed_tasks: int
    overdue_tasks: int
    total_projects: int
    total_sprints: int
    tickets_resolved: int

class EmployeeProfileContext(BaseModel):
    id: int
    name: str
    role: Optional[str]
    department_name: Optional[str]
    manager_name: Optional[str]

class PerformanceReportContext(BaseModel):
    employee: EmployeeProfileContext
    review_period: str
    goals: List[GoalResponse]
    alignments: List[GoalAlignmentResponse]
    metrics: EmployeeMetricsSnapshot
    work_summary: WorkSummary
    ai_analysis: Optional[PerformanceAIAnalysis]
    report_id: Optional[int] = None
    status: Optional[str] = None
    self_review: Optional[Any] = None
    manager_review: Optional[Any] = None
    
class OrganizationKPIs(BaseModel):
    total_employees: int
    active_goals: int
    completed_goals: int
    active_projects: int
    completed_tasks: int
    average_goal_progress: float
    average_performance_score: float

class DepartmentPerformance(BaseModel):
    department_id: int
    department_name: str
    employee_count: int
    goal_count: int
    average_goal_progress: float
    average_task_completion: float
    average_performance_score: float

class OrganizationPerformanceContext(BaseModel):
    kpis: OrganizationKPIs
    departments: List[DepartmentPerformance]
