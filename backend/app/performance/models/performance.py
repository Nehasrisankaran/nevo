import enum
from datetime import datetime
from typing import Optional, List

from sqlalchemy import (
    Boolean, Column, DateTime, Date, Enum, ForeignKey, JSON,
    Integer, String, Text, Float, UniqueConstraint
)
from sqlalchemy.orm import relationship, Mapped, mapped_column

from app.db.session import Base
from app.models.models import Organization, Department, Employee, User, Project

class GoalLevel(str, enum.Enum):
    organization = "organization"
    department = "department"
    individual = "individual"

class GoalStatus(str, enum.Enum):
    draft = "draft"
    pending_approval = "pending_approval"
    active = "active"
    on_track = "on_track"
    at_risk = "at_risk"
    behind = "behind"
    achieved = "achieved"
    closed = "closed"

class ReviewCycleStatus(str, enum.Enum):
    draft = "draft"
    open = "open"
    closed = "closed"

class ReviewStatus(str, enum.Enum):
    draft = "draft"
    open = "open"
    self_review_pending = "self_review_pending"
    self_review_submitted = "self_review_submitted"
    manager_review_pending = "manager_review_pending"
    manager_review_submitted = "manager_review_submitted"
    employee_acknowledgement_pending = "employee_acknowledgement_pending"
    employee_acknowledged = "employee_acknowledged"
    hr_review_pending = "hr_review_pending"
    finalized = "finalized"
    closed = "closed"

class Goal(Base):
    __tablename__ = "goals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    organization_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"), nullable=True)
    department_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("departments.id", ondelete="CASCADE"), nullable=True)
    owner_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("employees.id", ondelete="CASCADE"), nullable=True)
    parent_goal_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("goals.id", ondelete="SET NULL"), nullable=True)

    title: Mapped[str] = mapped_column(String(500), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    goal_level: Mapped[GoalLevel] = mapped_column(Enum(GoalLevel), nullable=False)

    review_period: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    start_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    target_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)

    target_value: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    current_value: Mapped[float] = mapped_column(Float, default=0)
    unit: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    weight: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    status: Mapped[GoalStatus] = mapped_column(Enum(GoalStatus), default=GoalStatus.draft)

    created_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    organization: Mapped[Optional["Organization"]] = relationship("Organization")
    department: Mapped[Optional["Department"]] = relationship("Department")
    owner: Mapped[Optional["Employee"]] = relationship("Employee")
    parent_goal: Mapped[Optional["Goal"]] = relationship("Goal", remote_side=[id], back_populates="child_goals")
    child_goals: Mapped[List["Goal"]] = relationship("Goal", back_populates="parent_goal")
    created_by: Mapped[Optional["User"]] = relationship("User")


class GoalAlignment(Base):
    __tablename__ = "goal_alignments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    child_goal_id: Mapped[int] = mapped_column(Integer, ForeignKey("goals.id", ondelete="CASCADE"), nullable=False)
    parent_goal_id: Mapped[int] = mapped_column(Integer, ForeignKey("goals.id", ondelete="CASCADE"), nullable=False)

    expected_contribution: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    alignment_weight: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint('child_goal_id', 'parent_goal_id', name='uix_goal_alignment'),
    )


class PerformanceEvidence(Base):
    __tablename__ = "performance_evidence"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    organization_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False)
    employee_id: Mapped[int] = mapped_column(Integer, ForeignKey("employees.id", ondelete="CASCADE"), nullable=False)

    source_type: Mapped[str] = mapped_column(String(50), nullable=False)
    source_id: Mapped[str] = mapped_column(String(100), nullable=False)

    project_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("projects.id", ondelete="SET NULL"), nullable=True)
    goal_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("goals.id", ondelete="SET NULL"), nullable=True)

    evidence_type: Mapped[str] = mapped_column(String(100), nullable=False)

    event_date: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    due_date: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    completion_date: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    status: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    metadata_payload: Mapped[Optional[dict]] = mapped_column("metadata", JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    project: Mapped[Optional["Project"]] = relationship("Project")
    goal: Mapped[Optional["Goal"]] = relationship("Goal")


class PerformanceReviewCycle(Base):
    __tablename__ = "performance_review_cycles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    organization_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False)
    
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    review_type: Mapped[str] = mapped_column(String(50), nullable=False) # e.g. "Annual", "Mid-Year"
    
    period_start: Mapped[datetime] = mapped_column(Date, nullable=False)
    period_end: Mapped[datetime] = mapped_column(Date, nullable=False)
    self_review_deadline: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    manager_review_deadline: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    
    status: Mapped[ReviewCycleStatus] = mapped_column(Enum(ReviewCycleStatus), default=ReviewCycleStatus.draft)
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    organization: Mapped["Organization"] = relationship("Organization")
    reports: Mapped[List["PerformanceReport"]] = relationship("PerformanceReport", back_populates="cycle")

class PerformanceReport(Base):
    __tablename__ = "performance_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    organization_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False)
    employee_id: Mapped[int] = mapped_column(Integer, ForeignKey("employees.id", ondelete="CASCADE"), nullable=False)
    cycle_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("performance_review_cycles.id", ondelete="SET NULL"), nullable=True)

    review_period: Mapped[str] = mapped_column(String(100), nullable=False)
    period_start: Mapped[datetime] = mapped_column(Date, nullable=False)
    period_end: Mapped[datetime] = mapped_column(Date, nullable=False)

    status: Mapped[ReviewStatus] = mapped_column(Enum(ReviewStatus), default=ReviewStatus.draft)

    score_raw: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    score_normalized: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    executive_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    metrics_snapshot: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    ai_insights: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    manager_feedback: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    finalized_snapshot_payload: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    self_review_submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    manager_review_submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    acknowledged_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    employee_acknowledgement_comment: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    generated_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    finalized_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    finalized_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("employees.id", ondelete="SET NULL"), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    organization: Mapped["Organization"] = relationship("Organization")
    employee: Mapped["Employee"] = relationship("Employee", foreign_keys=[employee_id])
    cycle: Mapped[Optional["PerformanceReviewCycle"]] = relationship("PerformanceReviewCycle", back_populates="reports")
    finalized_by: Mapped[Optional["Employee"]] = relationship("Employee", foreign_keys=[finalized_by_id])

    self_review: Mapped[Optional["EmployeeSelfReview"]] = relationship("EmployeeSelfReview", back_populates="report", uselist=False, cascade="all, delete-orphan")
    manager_review: Mapped[Optional["ManagerPerformanceReview"]] = relationship("ManagerPerformanceReview", back_populates="report", uselist=False, cascade="all, delete-orphan")


class EmployeeSelfReview(Base):
    __tablename__ = "employee_self_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    report_id: Mapped[int] = mapped_column(Integer, ForeignKey("performance_reports.id", ondelete="CASCADE"), nullable=False, unique=True)
    
    key_accomplishments: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    major_contributions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    challenges_faced: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    goals_achieved: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    goals_not_achieved: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    learning_development: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    support_required: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    future_objectives: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    employee_comments: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    report: Mapped["PerformanceReport"] = relationship("PerformanceReport", back_populates="self_review")

class ManagerPerformanceReview(Base):
    __tablename__ = "manager_performance_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    report_id: Mapped[int] = mapped_column(Integer, ForeignKey("performance_reports.id", ondelete="CASCADE"), nullable=False, unique=True)
    
    strengths: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    areas_for_improvement: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    performance_comments: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    goal_assessment: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    development_recommendations: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    recommended_objectives: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    manager_rating: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    
    ai_draft: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    report: Mapped["PerformanceReport"] = relationship("PerformanceReport", back_populates="manager_review")

class PerformanceReviewAudit(Base):
    __tablename__ = "performance_review_audits"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    report_id: Mapped[int] = mapped_column(Integer, ForeignKey("performance_reports.id", ondelete="CASCADE"), nullable=False)
    actor_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    
    action: Mapped[str] = mapped_column(String(100), nullable=False)
    previous_state: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    new_state: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    metadata_payload: Mapped[Optional[dict]] = mapped_column("metadata", JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    # Relationships
    report: Mapped["PerformanceReport"] = relationship("PerformanceReport")
    actor: Mapped["User"] = relationship("User")

class PerformanceAttentionSignal(Base):
    __tablename__ = "performance_attention_signals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(Integer, ForeignKey("employees.id", ondelete="CASCADE"), nullable=False)
    
    signal_type: Mapped[str] = mapped_column(String(100), nullable=False)
    severity: Mapped[str] = mapped_column(String(50), nullable=False) # e.g. "low", "medium", "high"
    supporting_evidence: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    
    detected_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    # Relationships
    employee: Mapped["Employee"] = relationship("Employee")
