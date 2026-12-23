import json
from datetime import date
from typing import List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import func
from fastapi import HTTPException, status

from app.models.models import User, Employee, Department, Task, TaskStatus, ETAStatus, Project
from app.performance.models.performance import Goal, GoalAlignment, PerformanceEvidence, PerformanceReport
from app.performance.schemas.performance_report import (
    PerformanceReportContext, EmployeeProfileContext, WorkSummary, 
    OrganizationPerformanceContext, OrganizationKPIs, DepartmentPerformance
)
from app.performance.metrics.engine import MetricsEngine
from app.performance.ai.service import AIService

class PerformanceReportAggregationService:
    def __init__(self, db: Session):
        self.db = db
        self.metrics_engine = MetricsEngine(db)
        self.ai_service = AIService(db)

    def get_employee_performance_context(
        self, 
        current_user: User, 
        employee_id: int, 
        start_date: date, 
        end_date: date,
        report_id: Optional[int] = None
    ) -> PerformanceReportContext:
        org_id = current_user.organization_id
        
        # 1. Authorize: Check if current_user is employee themselves, their manager, or HR/admin
        employee = self.db.query(Employee).filter(Employee.id == employee_id, Employee.organization_id == org_id).first()
        if not employee:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")
            
        if current_user.role not in ["admin", "super_admin", "hr"]:
            # If not admin, must be self or manager
            if current_user.employee and current_user.employee.id != employee_id and employee.reporting_manager_id != current_user.employee.id:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view this employee's performance data")
                
        # 2. Check if the report is finalized. If it is, and it has a snapshot, return it!
        report = None
        if report_id:
            report = self.db.query(PerformanceReport).filter(
                PerformanceReport.id == report_id,
                PerformanceReport.employee_id == employee_id
            ).first()
        else:
            report = self.db.query(PerformanceReport).filter(
                PerformanceReport.employee_id == employee_id,
                PerformanceReport.period_start <= end_date,
                PerformanceReport.period_end >= start_date
            ).first()
            if report:
                report_id = report.id
                
        if report and report.status == "finalized" and report.finalized_snapshot_payload:
            return PerformanceReportContext(**report.finalized_snapshot_payload)

        # 3. Build Profile
        manager_name = None
        if employee.reporting_manager_id:
            manager = self.db.query(Employee).filter(Employee.id == employee.reporting_manager_id).first()
            if manager and manager.user:
                manager_name = manager.user.full_name

        profile = EmployeeProfileContext(
            id=employee.id,
            name=employee.user.full_name,
            role=employee.designation,
            department_name=employee.department.name if employee.department else None,
            manager_name=manager_name
        )
        
        # 3. Fetch Goals
        goals = self.db.query(Goal).filter(
            Goal.organization_id == org_id,
            Goal.owner_id == employee_id
        ).all()
        
        goal_ids = [g.id for g in goals]
        alignments = []
        if goal_ids:
            alignments = self.db.query(GoalAlignment).filter(GoalAlignment.child_goal_id.in_(goal_ids)).all()

        # 4. Fetch Work Summary (Directly from tasks to represent "Overall Work")
        tasks = self.db.query(Task).filter(
            Task.assignees.any(id=employee_id),
            # Filter by date if applicable (ignoring for general overview right now or applying simple created_at filter)
        ).all()

        work_summary = WorkSummary(
            completed_tasks=len([t for t in tasks if t.status == TaskStatus.completed]),
            in_progress_tasks=len([t for t in tasks if t.status == TaskStatus.in_progress]),
            pending_tasks=len([t for t in tasks if t.status == TaskStatus.not_started]),
            delayed_tasks=len([t for t in tasks if getattr(t, 'eta_status', None) == 'delayed']), # Approximation
            overdue_tasks=0, # Need date comparison logic
            total_projects=len(set([t.project_id for t in tasks])),
            total_sprints=len(set([t.sprint_id for t in tasks if t.sprint_id])),
            tickets_resolved=0 # Would join with bugs
        )

        # 5. Compute Metrics Snapshot
        metrics = self.metrics_engine.calculate_employee_metrics(
            user=current_user,
            employee_id=employee_id,
            start_date=start_date,
            end_date=end_date
        )

        # 6. Generate/Fetch AI Analysis
        ai_analysis = None
        status_val = None
        
        if report:
            status_val = report.status.value
            
            # We would need evidence records for the AI prompt
            evidence = self.db.query(PerformanceEvidence).filter(
                PerformanceEvidence.employee_id == employee_id,
                PerformanceEvidence.event_date >= start_date,
                PerformanceEvidence.event_date <= end_date
            ).all()
            
            try:
                ai_analysis = self.ai_service.generate_analysis(
                    report_id=report_id,
                    employee_info=profile.dict(),
                    metrics=metrics,
                    goals=[g.dict() for g in goals] if (goals and hasattr(goals[0], 'dict')) else [{"id": g.id, "title": g.title} for g in goals],
                    evidence=[e.dict() for e in evidence] if (evidence and hasattr(evidence[0], 'dict')) else [{"id": e.id, "source_type": e.source_type} for e in evidence]
                )
            except Exception as e:
                # Log AI error but don't crash the report dashboard
                print(f"AI Service error: {str(e)}")

        from app.performance.schemas.goals import GoalResponse, GoalAlignmentResponse
        return PerformanceReportContext.model_validate({
            "employee": profile,
            "review_period": f"{start_date.isoformat()} to {end_date.isoformat()}",
            "goals": [GoalResponse.model_validate(g, from_attributes=True) for g in goals],
            "alignments": [GoalAlignmentResponse.model_validate(a, from_attributes=True) for a in alignments],
            "metrics": metrics,
            "work_summary": work_summary,
            "ai_analysis": ai_analysis,
            "report_id": report_id,
            "status": status_val
        })
        
    def get_organization_performance_context(self, current_user: User) -> OrganizationPerformanceContext:
        org_id = current_user.organization_id
        
        # Authorize
        if current_user.role not in ["admin", "super_admin", "hr", "manager"]:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view organization performance")
            
        total_employees = self.db.query(Employee).filter(Employee.organization_id == org_id).count()
        total_projects = self.db.query(Project).filter(Project.organization_id == org_id).count()
        
        # Goals
        all_goals = self.db.query(Goal).filter(Goal.organization_id == org_id).all()
        active_goals = [g for g in all_goals if getattr(g.status, "value", g.status) not in ["achieved", "abandoned"]]
        completed_goals = [g for g in all_goals if getattr(g.status, "value", g.status) == "achieved"]
        
        def calc_goal_progress(g):
            if g.target_value and g.target_value > 0:
                return min((g.current_value / g.target_value) * 100.0, 100.0)
            return 0.0
            
        avg_goal_progress = sum(calc_goal_progress(g) for g in all_goals) / len(all_goals) if all_goals else 0.0
        
        reports = self.db.query(PerformanceReport).filter(
            PerformanceReport.employee.has(organization_id=org_id)
        ).all()
        valid_reports = [r for r in reports if r.score_raw is not None]
        avg_performance_score = sum(r.score_raw for r in valid_reports) / len(valid_reports) if valid_reports else 0.0

        
        all_tasks = self.db.query(Task).join(Project).filter(Project.organization_id == org_id).all()
        completed_tasks = len([t for t in all_tasks if getattr(t.status, "value", t.status) == "completed"])
        
        kpis = OrganizationKPIs(
            total_employees=total_employees,
            active_goals=len(active_goals),
            completed_goals=len(completed_goals),
            active_projects=total_projects,
            completed_tasks=completed_tasks,
            average_goal_progress=avg_goal_progress,
            average_performance_score=avg_performance_score
        )
        
        departments = self.db.query(Department).filter(Department.organization_id == org_id).all()
        dept_stats = []
        for d in departments:
            # Map goals to departments if department_id matches, or if owner is in department
            emp_ids = [e.id for e in d.employees]
            dept_goals = [g for g in all_goals if g.department_id == d.id or (g.owner_id and g.owner_id in emp_ids)]
            # Dedup goals
            dept_goals = list({g.id: g for g in dept_goals}.values())
            
            dept_avg_goal_progress = sum(calc_goal_progress(g) for g in dept_goals) / len(dept_goals) if dept_goals else 0.0
            
            if emp_ids:
                dept_tasks = [t for t in all_tasks if getattr(t, "assignee_id", None) in emp_ids or any(a.id in emp_ids for a in getattr(t, "assignees", []))]
                dept_completed_tasks = len([t for t in dept_tasks if getattr(t.status, "value", t.status) == "completed"])
                dept_avg_task_completion = (dept_completed_tasks / len(dept_tasks) * 100.0) if dept_tasks else 0.0
                
                dept_reports = [r for r in valid_reports if r.employee_id in emp_ids]
                dept_avg_performance = sum(r.score_raw for r in dept_reports) / len(dept_reports) if dept_reports else 0.0
            else:
                dept_avg_task_completion = 0.0
                dept_avg_performance = 0.0
                
            dept_stats.append(DepartmentPerformance(
                department_id=d.id,
                department_name=d.name,
                employee_count=len(d.employees),
                goal_count=len(dept_goals),
                average_goal_progress=dept_avg_goal_progress,
                average_task_completion=dept_avg_task_completion,
                average_performance_score=dept_avg_performance
            ))
            
        return OrganizationPerformanceContext(
            kpis=kpis,
            departments=dept_stats
        )
