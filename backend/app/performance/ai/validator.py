import re
from fastapi import HTTPException
from app.performance.ai.schemas import PerformanceAIAnalysis
from app.performance.schemas.metrics import EmployeeMetricsSnapshot

class AIValidator:
    @staticmethod
    def validate(analysis: PerformanceAIAnalysis, metrics: EmployeeMetricsSnapshot) -> PerformanceAIAnalysis:
        # Example validation: if AI mentions a percentage like "95% completion" 
        # but the metrics say completion_rate is 72%, we log it or flag it.
        # This is a basic demonstration of a consistency check.
        
        # Helper to search for percentage claims
        def check_percentage_claims(text: str, actual_rate: float, metric_name: str):
            matches = re.findall(r'(\d{1,3})%', text)
            for match in matches:
                claimed_rate = float(match)
                # If there is a huge discrepancy (> 10%), it might be a hallucination
                if abs(claimed_rate - actual_rate) > 10.0:
                    # You could modify the text or raise an exception
                    raise ValueError(f"AI hallucinated {metric_name}. Claimed {claimed_rate}%, but actual is {actual_rate}%")

        try:
            # Check for hallucinated task completion rates
            check_percentage_claims(analysis.executive_summary, metrics.task_metrics.completion_rate, "task completion rate")
            
            # Additional checks could be added here to ensure it doesn't mention projects not in the evidence, etc.
        except ValueError as e:
            # In a real-world scenario, you might want to return a fallback or try regenerating
            # We'll just raise an exception that the service can handle
            raise e
            
        return analysis

    @staticmethod
    def validate_appraisal(draft, metrics: EmployeeMetricsSnapshot):
        from app.performance.ai.schemas import PerformanceAppraisalAIDraft
        if not isinstance(draft, PerformanceAppraisalAIDraft):
            raise ValueError("Invalid appraisal draft object")
            
        def check_percentage_claims(text: str, actual_rate: float, metric_name: str):
            if not text:
                return
            matches = re.findall(r'(\d{1,3})%', text)
            for match in matches:
                claimed_rate = float(match)
                if abs(claimed_rate - actual_rate) > 10.0:
                    raise ValueError(f"AI hallucinated {metric_name}. Claimed {claimed_rate}%, but actual is {actual_rate}%")
        
        try:
            if metrics and getattr(metrics, 'task_metrics', None):
                check_percentage_claims(getattr(draft, 'executive_summary', ''), metrics.task_metrics.completion_rate, "task completion rate")
                check_percentage_claims(getattr(draft, 'performance_overview', ''), metrics.task_metrics.completion_rate, "task completion rate")
        except ValueError as e:
            raise e
            
        return draft
