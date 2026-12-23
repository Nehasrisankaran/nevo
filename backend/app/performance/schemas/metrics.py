from pydantic import BaseModel
from typing import Optional

class TaskMetrics(BaseModel):
    assigned_tasks: int = 0
    completed_tasks: int = 0
    pending_tasks: int = 0
    delayed_tasks: int = 0
    completion_rate: float = 0.0

class SprintMetrics(BaseModel):
    assigned_sprints: int = 0
    completed_sprints: int = 0
    delayed_sprints: int = 0
    on_time_sprints: int = 0
    on_time_rate: float = 0.0

class ProjectMetrics(BaseModel):
    projects_contributed: int = 0
    active_projects: int = 0
    completed_projects: int = 0

class GoalMetrics(BaseModel):
    total_goals: int = 0
    achieved_goals: int = 0
    active_goals: int = 0
    at_risk_goals: int = 0
    goal_completion_rate: float = 0.0

class RecognitionMetrics(BaseModel):
    awards: int = 0
    appreciations: int = 0

class EmployeeMetricsSnapshot(BaseModel):
    task_metrics: TaskMetrics
    sprint_metrics: SprintMetrics
    project_metrics: ProjectMetrics
    goal_metrics: GoalMetrics
    recognition: RecognitionMetrics
    
    score_raw: float = 0.0
    score_normalized: float = 0.0
    overall_score: float = 0.0
