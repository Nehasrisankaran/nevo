from pydantic import BaseModel, Field
from typing import List, Optional

class GoalAnalysis(BaseModel):
    goal_id: int
    summary: str
    achievement_status: str
    evidence_references: List[str] = Field(default_factory=list)

class PerformanceAIAnalysis(BaseModel):
    executive_summary: str
    goal_analysis: List[GoalAnalysis] = Field(default_factory=list)
    strengths: List[str] = Field(default_factory=list)
    areas_for_attention: List[str] = Field(default_factory=list)
    delivery_observations: List[str] = Field(default_factory=list)
    notable_contributions: List[str] = Field(default_factory=list)
    development_observations: List[str] = Field(default_factory=list)
    confidence: str

class PerformanceAppraisalObservation(BaseModel):
    observation: str
    source_refs: List[str] = Field(default_factory=list)

class PerformanceAppraisalAIDraft(BaseModel):
    executive_summary: str
    performance_overview: str
    key_strengths: List[PerformanceAppraisalObservation] = Field(default_factory=list)
    areas_for_development: List[PerformanceAppraisalObservation] = Field(default_factory=list)
    goal_observations: List[PerformanceAppraisalObservation] = Field(default_factory=list)
    delivery_observations: List[PerformanceAppraisalObservation] = Field(default_factory=list)
    development_observations: List[PerformanceAppraisalObservation] = Field(default_factory=list)
    notable_contributions: List[PerformanceAppraisalObservation] = Field(default_factory=list)
    future_objective_suggestions: List[PerformanceAppraisalObservation] = Field(default_factory=list)
    manager_discussion_points: List[PerformanceAppraisalObservation] = Field(default_factory=list)
    confidence: str
