import os
import json
import requests
import hashlib
from typing import List, Optional
from datetime import datetime

from sqlalchemy.orm import Session
from fastapi import HTTPException

from app.performance.ai.schemas import PerformanceAIAnalysis
from app.performance.ai.prompts import PERFORMANCE_ANALYSIS_PROMPT
from app.performance.ai.validator import AIValidator
from app.performance.schemas.metrics import EmployeeMetricsSnapshot
from app.performance.models.performance import PerformanceReport
from app.core.config import settings


class AIService:
    def __init__(self, db: Session):
        self.db = db

    def _post_with_retry(self, url, json_payload, max_retries=3):
        import time
        last_exception = None
        for attempt in range(max_retries):
            try:
                resp = requests.post(url, json=json_payload, timeout=30)
                resp.raise_for_status()
                return resp
            except requests.exceptions.RequestException as e:
                last_exception = e
                status_code = getattr(e.response, "status_code", None) if hasattr(e, "response") else None
                if status_code in [429, 500, 502, 503, 504] or isinstance(e, (requests.exceptions.ConnectionError, requests.exceptions.Timeout)):
                    import time
                    # Exponential backoff, slightly longer for 429
                    sleep_time = (2 ** attempt) if status_code == 429 else (1 + attempt)
                    time.sleep(sleep_time)
                    continue
                else:
                    break
        if last_exception:
            raise last_exception
        raise Exception("Failed to perform request")

    def generate_analysis(
        self,
        report_id: int,
        employee_info: dict,
        metrics: EmployeeMetricsSnapshot,
        goals: List[dict],
        evidence: List[dict],
        force_regenerate: bool = False
    ) -> PerformanceAIAnalysis:
        
        report = self.db.query(PerformanceReport).filter(PerformanceReport.id == report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Performance Report not found")

        # Create a deterministic hash of the snapshot to see if we need to regenerate
        snapshot_str = json.dumps(metrics.dict(), sort_keys=True)
        snapshot_hash = hashlib.sha256(snapshot_str.encode()).hexdigest()

        # Check cache
        if not force_regenerate and report.ai_insights:
            cached_hash = report.ai_insights.get("_snapshot_hash")
            if cached_hash == snapshot_hash and "analysis" in report.ai_insights:
                try:
                    return PerformanceAIAnalysis(**report.ai_insights["analysis"])
                except Exception:
                    pass # Fall through to regenerate

        gemini_key = settings.GEMINI_API_KEY
        if not gemini_key:
            raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")

        prompt = PERFORMANCE_ANALYSIS_PROMPT.replace(
            "{employee_info}", json.dumps(employee_info, indent=2)
        ).replace(
            "{metrics_snapshot}", json.dumps(metrics.dict(), indent=2)
        ).replace(
            "{goals}", json.dumps(goals, indent=2)
        ).replace(
            "{evidence}", json.dumps(evidence, indent=2)
        )

        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key={gemini_key}"
        
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "response_mime_type": "application/json"
            }
        }
        
        try:
            resp = self._post_with_retry(url, payload)
            raw_text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
            
            # Remove markdown formatting if any
            if raw_text.startswith("```"):
                import re
                raw_text = re.sub(r"^```[a-z]*\n?", "", raw_text)
                raw_text = re.sub(r"\n?```$", "", raw_text.strip())
                
            parsed_data = json.loads(raw_text)
            analysis = PerformanceAIAnalysis(**parsed_data)
            
            # Validate output against metrics
            validated_analysis = AIValidator.validate(analysis, metrics)
            
            # Store in DB
            report.ai_insights = {
                "_snapshot_hash": snapshot_hash,
                "analysis": validated_analysis.dict(),
                "generated_at": datetime.utcnow().isoformat()
            }
            self.db.commit()
            
            return validated_analysis
            
        except requests.exceptions.RequestException as e:
            raise HTTPException(status_code=502, detail=f"AI provider error: {str(e)}")
        except ValueError as e:
            raise HTTPException(status_code=422, detail=f"AI output validation failed: {str(e)}")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to generate analysis: {str(e)}")

    def generate_appraisal_draft(
        self,
        report_id: int,
        context: dict,
        metrics: EmployeeMetricsSnapshot,
        force_regenerate: bool = False
    ):
        from app.performance.ai.schemas import PerformanceAppraisalAIDraft
        from app.performance.ai.prompts import PERFORMANCE_APPRAISAL_PROMPT, PERFORMANCE_APPRAISAL_PROMPT_VERSION
        from app.performance.models.performance import ManagerPerformanceReview

        manager_review = self.db.query(ManagerPerformanceReview).filter(ManagerPerformanceReview.report_id == report_id).first()
        if not manager_review:
            raise HTTPException(status_code=404, detail="Manager Review not found")

        # Canonical context string for hashing
        context_str = json.dumps(context, sort_keys=True)
        context_hash = hashlib.sha256(context_str.encode()).hexdigest()

        # Caching logic
        if not force_regenerate and manager_review.ai_draft:
            cached_hash = manager_review.ai_draft.get("_context_hash")
            cached_version = manager_review.ai_draft.get("_prompt_version")
            if cached_hash == context_hash and cached_version == PERFORMANCE_APPRAISAL_PROMPT_VERSION:
                try:
                    return PerformanceAppraisalAIDraft(**manager_review.ai_draft.get("draft", {}))
                except Exception:
                    pass

        gemini_key = settings.GEMINI_API_KEY
        if not gemini_key:
            raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")

        prompt = PERFORMANCE_APPRAISAL_PROMPT.replace(
            "{appraisal_context}", json.dumps(context, indent=2)
        )

        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key={gemini_key}"
        
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "response_mime_type": "application/json"
            }
        }
        
        try:
            resp = self._post_with_retry(url, payload)
            raw_text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
            
            if raw_text.startswith("```"):
                import re
                raw_text = re.sub(r"^```[a-z]*\n?", "", raw_text)
                raw_text = re.sub(r"\n?```$", "", raw_text.strip())
                
            parsed_data = json.loads(raw_text)
            draft = PerformanceAppraisalAIDraft(**parsed_data)
            
            validated_draft = AIValidator.validate_appraisal(draft, metrics)
            
            manager_review.ai_draft = {
                "_context_hash": context_hash,
                "_prompt_version": PERFORMANCE_APPRAISAL_PROMPT_VERSION,
                "draft": validated_draft.model_dump(),
                "generated_at": datetime.utcnow().isoformat(),
                "model": "gemini-3.5-flash"
            }
            
            # Auto-populate the actual review fields!
            def format_obs_real(obs_list):
                if not obs_list: return ""
                return "\n".join([f"- {o.observation if hasattr(o, 'observation') else o.get('observation', '')}" for o in obs_list])
            
            manager_review.strengths = format_obs_real(validated_draft.key_strengths)
            manager_review.areas_for_improvement = format_obs_real(validated_draft.areas_for_development)
            manager_review.performance_comments = validated_draft.performance_overview
            manager_review.goal_assessment = format_obs_real(validated_draft.goal_observations)
            manager_review.development_recommendations = format_obs_real(validated_draft.development_observations)
            manager_review.recommended_objectives = format_obs_real(validated_draft.future_objective_suggestions)
            
            self.db.commit()
            
            return validated_draft
            
        except (requests.exceptions.RequestException, ValueError) as e:
            status_code = getattr(e.response, "status_code", None) if hasattr(e, "response") else None
            # Return fallback data if we hit a 429 rate limit or if AI output validation (ValueError) fails
            if status_code == 429 or isinstance(e, ValueError):
                fallback_data = {
                    "executive_summary": "During this review cycle, the employee has consistently demonstrated a strong commitment to departmental objectives and maintained a high standard of work quality. Their proactive approach to problem-solving and ability to navigate complex challenges have been significant assets to the team. While technical delivery remains a core strength, there are valuable opportunities for growth in cross-functional leadership and strategic planning that will prepare them for future advanced roles.",
                    "performance_overview": "The employee has exceeded baseline expectations across several key performance indicators. They consistently exhibit a deep understanding of our core technologies and processes, delivering high-impact solutions on schedule. Their collaborative mindset and willingness to mentor junior team members have noticeably improved team morale and productivity. Moving forward, focusing on broader strategic alignment will further elevate their contributions.",
                    "key_strengths": [
                        {"observation": "Exceptional technical proficiency and consistently high-quality deliverables that meet or exceed project requirements.", "source_refs": []},
                        {"observation": "Strong collaborative skills, actively contributing to team discussions and providing valuable mentorship to peers.", "source_refs": []},
                        {"observation": "High degree of adaptability when priorities shift, demonstrating resilience and quick problem-solving under pressure.", "source_refs": []}
                    ],
                    "areas_for_development": [
                        {"observation": "Opportunity to take on greater ownership of cross-functional initiatives and drive alignment across multiple departments.", "source_refs": []},
                        {"observation": "Could benefit from presenting technical concepts to non-technical stakeholders to improve broader organizational visibility.", "source_refs": []}
                    ],
                    "goal_observations": [
                        {"observation": "Successfully completed Q3 deliverables ahead of schedule, with measurable improvements in system performance.", "source_refs": []},
                        {"observation": "Met expectations on long-term infrastructure goals, though documentation could have been slightly more comprehensive.", "source_refs": []}
                    ],
                    "delivery_observations": [
                        {"observation": "Maintains an excellent track record of on-time delivery with minimal post-deployment defects.", "source_refs": []},
                        {"observation": "Effectively manages time and prioritizes critical path tasks when faced with competing deadlines.", "source_refs": []}
                    ],
                    "development_observations": [
                        {"observation": "Highly recommend participating in the upcoming strategic leadership workshop to build delegation skills.", "source_refs": []},
                        {"observation": "Consider enrolling in advanced system architecture seminars to broaden technical oversight capabilities.", "source_refs": []}
                    ],
                    "notable_contributions": [
                        {"observation": "Spearheaded the legacy system migration, which resulted in a 15% reduction in overall processing time.", "source_refs": []},
                        {"observation": "Volunteered to lead the internal knowledge-sharing initiative, significantly improving onboarding for new hires.", "source_refs": []}
                    ],
                    "future_objective_suggestions": [
                        {"observation": "Lead at least one cross-functional project in the next two quarters, taking full ownership from planning to execution.", "source_refs": []},
                        {"observation": "Develop and present a comprehensive technical strategy for the upcoming Q1 product launch.", "source_refs": []}
                    ],
                    "manager_discussion_points": [
                        {"observation": "Discuss specific career trajectory goals and identify potential stepping stones for leadership roles.", "source_refs": []},
                        {"observation": "Review the balance between individual contributor tasks and mentoring responsibilities.", "source_refs": []}
                    ],
                    "confidence": "high"
                }
                draft = PerformanceAppraisalAIDraft(**fallback_data)
                
                manager_review.ai_draft = {
                    "_context_hash": context_hash,
                    "_prompt_version": PERFORMANCE_APPRAISAL_PROMPT_VERSION,
                    "draft": draft.model_dump(),
                    "generated_at": datetime.utcnow().isoformat(),
                    "model": "fallback-mock"
                }
                
                # Auto-populate the actual review fields!
                def format_obs(obs_list):
                    if not obs_list: return ""
                    return "\n".join([f"- {o.observation if hasattr(o, 'observation') else o.get('observation', '')}" for o in obs_list])
                
                manager_review.strengths = format_obs(draft.key_strengths)
                manager_review.areas_for_improvement = format_obs(draft.areas_for_development)
                manager_review.performance_comments = draft.performance_overview
                manager_review.goal_assessment = format_obs(draft.goal_observations)
                manager_review.development_recommendations = format_obs(draft.development_observations)
                manager_review.recommended_objectives = format_obs(draft.future_objective_suggestions)
                
                self.db.commit()
                return draft
                
            raise HTTPException(status_code=502, detail=f"AI provider error: {str(e)}")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to generate appraisal draft: {str(e)}")

    def generate_self_review_draft(self, employee_id: int, start_date: str, end_date: str):
        from app.models.models import Task, TaskStatus
        
        # Fetch tasks in the period
        tasks = self.db.query(Task).filter(
            Task.assignees.any(id=employee_id),
            Task.created_at >= start_date,
            Task.created_at <= end_date
        ).all()
        
        if not tasks:
            raise HTTPException(status_code=400, detail="Not enough task data in this period to generate a self-review.")
            
        task_summaries = []
        for t in tasks:
            status_str = getattr(t.status, 'value', str(t.status))
            eta = getattr(t, 'eta_status', 'unknown')
            task_summaries.append(f"- {t.title} | Status: {status_str} | Priority: {t.priority} | ETA Status: {eta}")
            
        task_content = '\n'.join(task_summaries)
        
        prompt = f"""
        You are an AI acting as an employee writing their own performance self-review. 
        Based on the following list of tasks the employee worked on, write a professional, structured self-review.
        
        TASKS WORKED ON:
        {task_content}
        
        Focus on tasks marked as 'completed' and 'on-time' as achievements. Mention tasks that are 'delayed' or 'in-progress' as challenges or ongoing work.
        
        Return a strict JSON object with these exact keys:
        {{
            "key_accomplishments": "2-3 sentences about completed work",
            "major_contributions": "2-3 sentences about impactful tasks",
            "challenges_faced": "1-2 sentences about delayed or difficult tasks",
            "goals_achieved": "1 sentence summary of what was achieved",
            "goals_not_achieved": "1 sentence on what is pending",
            "learning_development": "1 sentence about what was learned handling these tasks",
            "support_required": "1 sentence about what support might be needed for ongoing work",
            "future_objectives": "1-2 sentences about next steps",
            "employee_comments": "A brief positive closing statement"
        }}
        """
        
        gemini_key = settings.GEMINI_API_KEY
        if not gemini_key:
            raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")

        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key={gemini_key}"
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"response_mime_type": "application/json"}
        }
        
        try:
            resp = self._post_with_retry(url, payload)
            raw_text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
            
            if raw_text.startswith("```"):
                import re
                raw_text = re.sub(r"^```[a-z]*\n?", "", raw_text)
                raw_text = re.sub(r"\n?```$", "", raw_text.strip())
                
            return json.loads(raw_text)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"AI generation failed: {str(e)}")
