from sqlalchemy.orm import Session
from datetime import datetime, date
from typing import List
try:
    import google.generativeai as genai
except ImportError:
    genai = None
import json

from app.models.models import Employee, User
from app.performance.models.performance import PerformanceAttentionSignal
from app.performance.services.performance_report import PerformanceReportAggregationService
from app.core.config import settings

class AttentionSignalService:
    def __init__(self, db: Session):
        self.db = db
        if settings.GEMINI_API_KEY:
            genai.configure(api_key=settings.GEMINI_API_KEY)
            self.model = genai.GenerativeModel('gemini-1.5-pro')
        else:
            self.model = None

    def analyze_employee(self, employee_id: int, current_user: User) -> List[PerformanceAttentionSignal]:
        """
        Analyzes an employee's recent metrics and generates attention signals if performance is slipping.
        This is an 'Agentic' feature that acts proactively.
        """
        # Get metrics for the last 30 days
        agg_service = PerformanceReportAggregationService(self.db)
        
        # Determine date range (last 30 days)
        # Note: In a real app we might look at a longer baseline vs recent
        end_date = date.today()
        from dateutil.relativedelta import relativedelta
        start_date = end_date - relativedelta(days=30)
        
        context = agg_service.get_employee_performance_context(
            current_user=current_user,
            employee_id=employee_id,
            start_date=start_date,
            end_date=end_date
        )

        metrics = context.metrics
        goals = context.goals

        signals = []

        # 1. Deterministic Signals
        if metrics.task_metrics.completion_rate < 50 and metrics.task_metrics.assigned_tasks > 5:
            self._create_signal(
                employee_id,
                "Low Task Completion",
                "high",
                f"Task completion rate is {metrics.task_metrics.completion_rate}% over the last 30 days ({metrics.task_metrics.completed_tasks}/{metrics.task_metrics.assigned_tasks} completed)."
            )

        # Check goals for "at_risk" or "behind"
        for goal in goals:
            if goal.status in ["at_risk", "behind"]:
                self._create_signal(
                    employee_id,
                    "Goal At Risk",
                    "medium",
                    f"Goal '{goal.title}' is marked as {goal.status}. Current progress: {goal.current_value}%."
                )

        # Fetch recent tasks to analyze qualitative performance
        from app.models.models import Task, TaskStatus
        recent_tasks = self.db.query(Task).filter(
            Task.assignees.any(id=employee_id),
            Task.created_at >= start_date
        ).all()
        
        task_summaries = []
        for t in recent_tasks:
            status_str = getattr(t.status, 'value', str(t.status))
            task_summaries.append(f"- {t.title} (Status: {status_str}, Priority: {t.priority})")
        task_content = '\n'.join(task_summaries) if task_summaries else "No specific tasks recorded in this period."

        # 2. Agentic Signal (AI analysis)
        if self.model and (metrics.task_metrics.assigned_tasks > 0 or len(goals) > 0):
            try:
                prompt = f"""
                You are an HR AI Assistant monitoring employee performance.
                Analyze the following data for the last 30 days. Pay close attention to the ACTUAL WORK (Task Content) to determine if the employee is struggling with complex tasks, doing high-impact work, or falling behind.
                
                METRICS:
                Tasks: {metrics.task_metrics.completion_rate}% completion ({metrics.task_metrics.completed_tasks}/{metrics.task_metrics.assigned_tasks})
                Sprints: {metrics.sprint_metrics.on_time_rate}% on time
                Goals: {len(goals)} goals active.
                
                RECENT TASKS WORKED ON:
                {task_content}
                
                Identify ONE major performance risk if there is one (e.g., struggling with high priority tasks, taking on too many tasks but not completing them, etc). 
                If the task list shows they are handling their work well, or there's not enough data, return NO_RISK.
                If you find a risk, respond in strict JSON format:
                {{
                    "signal_type": "Brief title of the risk",
                    "severity": "low" | "medium" | "high",
                    "evidence": "1-2 sentence explanation of why this is a risk based on the specific tasks they are working on."
                }}
                If no risk, return exactly the string "NO_RISK".
                """
                response = self.model.generate_content(prompt)
                text = response.text.strip()
                
                if "NO_RISK" not in text:
                    # Clean markdown if present
                    if text.startswith("```json"):
                        text = text[7:-3]
                    elif text.startswith("```"):
                        text = text[3:-3]
                        
                    risk_data = json.loads(text)
                    self._create_signal(
                        employee_id,
                        f"AI Insight: {risk_data.get('signal_type', 'Performance Trend')}",
                        risk_data.get('severity', 'low'),
                        risk_data.get('evidence', 'AI identified a potential downward trend.')
                    )
            except Exception as e:
                print(f"AI Signal Generation failed: {e}")

        # Return active signals
        return self.get_active_signals(employee_id)

    def _create_signal(self, employee_id: int, signal_type: str, severity: str, evidence: str):
        # Check if identical active signal already exists
        existing = self.db.query(PerformanceAttentionSignal).filter(
            PerformanceAttentionSignal.employee_id == employee_id,
            PerformanceAttentionSignal.signal_type == signal_type,
            PerformanceAttentionSignal.resolved_at == None
        ).first()
        
        if existing:
            return existing
            
        signal = PerformanceAttentionSignal(
            employee_id=employee_id,
            signal_type=signal_type,
            severity=severity,
            supporting_evidence=evidence
        )
        self.db.add(signal)
        self.db.commit()
        self.db.refresh(signal)
        return signal

    def get_active_signals(self, employee_id: int) -> List[PerformanceAttentionSignal]:
        return self.db.query(PerformanceAttentionSignal).filter(
            PerformanceAttentionSignal.employee_id == employee_id,
            PerformanceAttentionSignal.resolved_at == None
        ).order_by(PerformanceAttentionSignal.detected_at.desc()).all()
        
    def get_manager_signals(self, manager_id: int) -> List[PerformanceAttentionSignal]:
        return self.db.query(PerformanceAttentionSignal).join(Employee).filter(
            Employee.reporting_manager_id == manager_id,
            PerformanceAttentionSignal.resolved_at == None
        ).order_by(PerformanceAttentionSignal.detected_at.desc()).all()
        
    def resolve_signal(self, signal_id: int):
        signal = self.db.query(PerformanceAttentionSignal).filter(PerformanceAttentionSignal.id == signal_id).first()
        if signal and not signal.resolved_at:
            signal.resolved_at = datetime.utcnow()
            self.db.commit()
        return signal
