from typing import List, Optional
from datetime import date
from sqlalchemy.orm import Session
from app.performance.models.performance import PerformanceEvidence, Goal, GoalStatus, GoalLevel
from app.performance.schemas.metrics import (
    TaskMetrics, SprintMetrics, ProjectMetrics, GoalMetrics, RecognitionMetrics, EmployeeMetricsSnapshot
)
from app.models.models import User, Task, TaskStatus

class MetricsEngine:
    def __init__(self, db: Session):
        self.db = db

    def calculate_employee_metrics(
        self, 
        user: User, 
        employee_id: int, 
        start_date: date, 
        end_date: date
    ) -> EmployeeMetricsSnapshot:
        """
        Calculates a deterministic metrics snapshot for an employee based on
        normalized performance evidence and goals within a date range.
        """
        org_id = user.organization_id

        # 1. Fetch Evidence
        evidence_records = self.db.query(PerformanceEvidence).filter(
            PerformanceEvidence.organization_id == org_id,
            PerformanceEvidence.employee_id == employee_id,
            PerformanceEvidence.event_date >= start_date,
            PerformanceEvidence.event_date <= end_date
        ).all()

        # 2. Fetch Goals
        goals = self.db.query(Goal).filter(
            Goal.organization_id == org_id,
            Goal.owner_id == employee_id,
            Goal.goal_level == GoalLevel.individual
        ).all()

        # Fetch Actual Tasks
        tasks = self.db.query(Task).filter(
            Task.assignees.any(id=employee_id),
            Task.created_at <= end_date,
            Task.created_at >= start_date
        ).all()

        assigned_tasks = len(tasks)
        completed_tasks = len([t for t in tasks if t.status == TaskStatus.completed])
        delayed_tasks = len([t for t in tasks if getattr(t, 'eta_status', None) == 'delayed'])
        task_completion_rate = (completed_tasks / assigned_tasks * 100) if assigned_tasks > 0 else 100.0

        task_metrics = TaskMetrics(
            assigned_tasks=assigned_tasks,
            completed_tasks=completed_tasks,
            pending_tasks=assigned_tasks - completed_tasks,
            delayed_tasks=delayed_tasks,
            completion_rate=round(task_completion_rate, 2)
        )
        
        # Approximate Sprints based on tasks
        sprint_ids = set([t.sprint_id for t in tasks if t.sprint_id])
        sprint_metrics = SprintMetrics(
            assigned_sprints=len(sprint_ids),
            completed_sprints=len(sprint_ids), # Approximation
            delayed_sprints=0,
            on_time_sprints=len(sprint_ids),
            on_time_rate=100.0
        )
        
        # Approximate Projects based on tasks
        project_ids = set([t.project_id for t in tasks if t.project_id])
        project_metrics = ProjectMetrics(
            projects_contributed=len(project_ids),
            active_projects=len(project_ids),
            completed_projects=0
        )
        
        # Calculate Goal Metrics
        goal_metrics = self._calculate_goal_metrics(goals)
        
        # Calculate Recognition Metrics
        recognition_metrics = self._calculate_recognition_metrics(evidence_records)

        # 3. Compute Normalized Score
        # (This uses placeholder weights that would normally be configurable)
        score_raw, score_normalized = self._compute_performance_score(
            task_metrics, sprint_metrics, project_metrics, goal_metrics, recognition_metrics
        )

        return EmployeeMetricsSnapshot(
            task_metrics=task_metrics,
            sprint_metrics=sprint_metrics,
            project_metrics=project_metrics,
            goal_metrics=goal_metrics,
            recognition=recognition_metrics,
            score_raw=score_raw,
            score_normalized=score_normalized,
            overall_score=score_normalized
        )

    def _calculate_task_metrics(self, records: List[PerformanceEvidence]) -> TaskMetrics:
        task_records = [r for r in records if r.source_type == "task"]
        
        # Note: In a real implementation, you might track 'assigned', 'completed', 'delayed' explicitly
        # via evidence_type or status
        assigned = len([r for r in task_records if r.evidence_type == "assignment"])
        completed = len([r for r in task_records if r.evidence_type == "completion"])
        delayed = len([r for r in task_records if r.evidence_type == "delay"])
        
        # Fallback if completion rate logic is simple
        completion_rate = (completed / assigned * 100) if assigned > 0 else 0.0
        
        return TaskMetrics(
            assigned_tasks=assigned,
            completed_tasks=completed,
            pending_tasks=assigned - completed,
            delayed_tasks=delayed,
            completion_rate=round(completion_rate, 2)
        )

    def _calculate_sprint_metrics(self, records: List[PerformanceEvidence]) -> SprintMetrics:
        sprint_records = [r for r in records if r.source_type == "sprint"]
        
        assigned = len([r for r in sprint_records if r.evidence_type == "assignment"])
        completed = len([r for r in sprint_records if r.evidence_type == "completion"])
        delayed = len([r for r in sprint_records if r.evidence_type == "delay"])
        on_time = completed - delayed if completed >= delayed else 0
        
        on_time_rate = (on_time / completed * 100) if completed > 0 else 0.0
        
        return SprintMetrics(
            assigned_sprints=assigned,
            completed_sprints=completed,
            delayed_sprints=delayed,
            on_time_sprints=on_time,
            on_time_rate=round(on_time_rate, 2)
        )

    def _calculate_project_metrics(self, records: List[PerformanceEvidence]) -> ProjectMetrics:
        # Number of unique project IDs contributed to
        project_ids = set([r.project_id for r in records if r.project_id is not None])
        
        # For simplicity, just counting unique projects as 'contributed'
        return ProjectMetrics(
            projects_contributed=len(project_ids),
            active_projects=0, # Would need project status mapping
            completed_projects=0 # Would need project status mapping
        )

    def _calculate_goal_metrics(self, goals: List[Goal]) -> GoalMetrics:
        total = len(goals)
        achieved = len([g for g in goals if g.status == GoalStatus.achieved])
        active = len([g for g in goals if g.status in [GoalStatus.active, GoalStatus.on_track]])
        at_risk = len([g for g in goals if g.status in [GoalStatus.at_risk, GoalStatus.behind]])
        
        completion_rate = (achieved / total * 100) if total > 0 else 100.0
        
        return GoalMetrics(
            total_goals=total,
            achieved_goals=achieved,
            active_goals=active,
            at_risk_goals=at_risk,
            goal_completion_rate=round(completion_rate, 2)
        )

    def _calculate_recognition_metrics(self, records: List[PerformanceEvidence]) -> RecognitionMetrics:
        recognition_records = [r for r in records if r.source_type == "recognition"]
        awards = len([r for r in recognition_records if r.evidence_type == "award"])
        appreciations = len([r for r in recognition_records if r.evidence_type == "appreciation"])
        
        return RecognitionMetrics(
            awards=awards,
            appreciations=appreciations
        )

    def _compute_performance_score(
        self,
        task: TaskMetrics,
        sprint: SprintMetrics,
        project: ProjectMetrics,
        goal: GoalMetrics,
        recognition: RecognitionMetrics
    ) -> tuple[float, float]:
        """
        Deterministic scoring function. 
        Weights should be loaded from configuration.
        """
        weights = {
            "goal_achievement": 0.30,
            "task_completion": 0.20,
            "delivery_timeliness": 0.15,
            "quality": 0.15,
            "project_contribution": 0.10,
            "development": 0.05,
            "recognition": 0.05
        }

        # Calculate scores out of 100 for each section
        goal_score = goal.goal_completion_rate
        task_score = task.completion_rate
        time_score = sprint.on_time_rate
        
        # Dummy metrics for things not fully measured yet
        quality_score = 100.0 # Placeholder
        project_score = 100.0 if project.projects_contributed > 0 else 0.0
        dev_score = 100.0 # Placeholder
        rec_score = 100.0 if (recognition.awards + recognition.appreciations) > 0 else 0.0

        raw_score = (
            (goal_score * weights["goal_achievement"]) +
            (task_score * weights["task_completion"]) +
            (time_score * weights["delivery_timeliness"]) +
            (quality_score * weights["quality"]) +
            (project_score * weights["project_contribution"]) +
            (dev_score * weights["development"]) +
            (rec_score * weights["recognition"])
        )

        normalized_score = round(raw_score, 2)
        
        return raw_score, normalized_score
