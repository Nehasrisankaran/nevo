import enum
import uuid
from datetime import datetime
from typing import Optional, List

from sqlalchemy import (
    Boolean, Column, DateTime, Date, Enum, ForeignKey, JSON,
    Integer, String, Text, Table, UniqueConstraint, Float
)
from sqlalchemy.orm import relationship, Mapped, mapped_column
from sqlalchemy.dialects.postgresql import UUID

from app.db.session import Base


# ────────────────────────────────────────────────
# ENUMS
# ────────────────────────────────────────────────

class DepartmentStatus(str, enum.Enum):
    active = 'active'
    inactive = 'inactive'

class UserRole(str, enum.Enum):
    super_admin = "super_admin"
    admin = "admin"
    manager = "manager"
    team_lead = "team_lead"
    employee = "employee"
    hr = "hr"
    intern = "intern"
    qa = "qa"


class AccessTargetType(str, enum.Enum):
    module = "module"
    role = "role"
    user = "user"


class EmploymentStatus(str, enum.Enum):
    active = "active"
    on_leave = "on_leave"
    terminated = "terminated"




class ProjectStatus(str, enum.Enum):
    planning = "planning"
    active = "active"
    on_hold = "on_hold"
    completed = "completed"
    cancelled = "cancelled"


class ProjectWorkMode(str, enum.Enum):
    standard = "standard"
    milestone = "milestone"
    sprint = "sprint"
    milestone_sprint = "milestone_sprint"


class TaskType(str, enum.Enum):
    feature = "Feature"
    bug = "Bug"
    enhancement = "Enhancement"
    tech_debt = "Tech Debt"


class Priority(str, enum.Enum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"


class TaskStatus(str, enum.Enum):
    not_started = "not_started"
    in_progress = "in_progress"
    in_review = "in_review"
    qa_analysis = "qa_analysis"
    blocked = "blocked"
    completed = "completed"
    cancelled = "cancelled"


class MilestoneStatus(str, enum.Enum):
    upcoming = "upcoming"
    in_progress = "in_progress"
    completed = "completed"
    delayed = "delayed"


class DependencyType(str, enum.Enum):
    blocks = "blocks"
    blocked_by = "blocked_by"
    relates_to = "relates_to"


class ETAStatus(str, enum.Enum):
    on_track = "on_track"
    at_risk = "at_risk"
    delayed = "delayed"
    completed = "completed"
    blocked = "blocked"



# ────────────────────────────────────────────────
# ASSOCIATION TABLES
# ────────────────────────────────────────────────

team_members = Table(
    "team_members",
    Base.metadata,
    Column("team_id", Integer, ForeignKey("teams.id", ondelete="CASCADE"), primary_key=True),
    Column("employee_id", Integer, ForeignKey("employees.id", ondelete="CASCADE"), primary_key=True),
)

task_assignees = Table(
    "task_assignees",
    Base.metadata,
    Column("task_id", Integer, ForeignKey("tasks.id", ondelete="CASCADE"), primary_key=True),
    Column("employee_id", Integer, ForeignKey("employees.id", ondelete="CASCADE"), primary_key=True),
)

project_members = Table(
    "project_members",
    Base.metadata,
    Column("project_id", Integer, ForeignKey("projects.id", ondelete="CASCADE"), primary_key=True),
    Column("employee_id", Integer, ForeignKey("employees.id", ondelete="CASCADE"), primary_key=True),
    Column("role", String(64), nullable=True),
)

task_watchers = Table(
    "task_watchers",
    Base.metadata,
    Column("task_id", Integer, ForeignKey("tasks.id", ondelete="CASCADE"), primary_key=True),
    Column("employee_id", Integer, ForeignKey("employees.id", ondelete="CASCADE"), primary_key=True),
)

task_collaborators = Table(
    "task_collaborators",
    Base.metadata,
    Column("task_id", Integer, ForeignKey("tasks.id", ondelete="CASCADE"), primary_key=True),
    Column("employee_id", Integer, ForeignKey("employees.id", ondelete="CASCADE"), primary_key=True),
)


# ────────────────────────────────────────────────
# MODELS
# ────────────────────────────────────────────────

class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    logo_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    website: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    industry: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    settings: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    departments: Mapped[List["Department"]] = relationship(back_populates="organization")
    teams: Mapped[List["Team"]] = relationship(back_populates="organization")
    employees: Mapped[List["Employee"]] = relationship(back_populates="organization")
    projects: Mapped[List["Project"]] = relationship(back_populates="organization")
    users: Mapped[List["User"]] = relationship(back_populates="organization")


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(Enum(UserRole), default=UserRole.employee)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_external: Mapped[bool] = mapped_column(Boolean, default=False)
    organization_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("organizations.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    last_login: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    preferences: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    organization: Mapped[Optional["Organization"]] = relationship(back_populates="users")
    employee: Mapped[Optional["Employee"]] = relationship(back_populates="user", uselist=False)

    @property
    def employee_type(self) -> Optional[str]:
        return self.employee.employee_type if self.employee else None



class Department(Base):
    __tablename__ = 'departments'

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    organization_id: Mapped[int] = mapped_column(Integer, ForeignKey('organizations.id', ondelete='CASCADE'))
    head_employee_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey('employees.id', ondelete='SET NULL'), nullable=True)
    status: Mapped[DepartmentStatus] = mapped_column(Enum(DepartmentStatus), default=DepartmentStatus.active)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    organization: Mapped['Organization'] = relationship(back_populates='departments')
    employees: Mapped[List['Employee']] = relationship(
        'Employee',
        back_populates='department',
        primaryjoin='Department.id == Employee.department_id',
        foreign_keys='Employee.department_id'
    )
    head_employee: Mapped[Optional['Employee']] = relationship(
        'Employee',
        foreign_keys=[head_employee_id]
    )
    teams: Mapped[List['Team']] = relationship(back_populates='department')


class Employee(Base):
    __tablename__ = "employees"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    organization_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"))
    department_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("departments.id"), nullable=True)
    employee_code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    designation: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    location: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    avatar_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    reporting_manager_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("employees.id"), nullable=True)
    status: Mapped[EmploymentStatus] = mapped_column(Enum(EmploymentStatus), default=EmploymentStatus.active)
    date_joined: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    employee_type: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    dob: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    blood_group: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)
    personal_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    emergency_contact: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    permanent_address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_external: Mapped[bool] = mapped_column(Boolean, default=False)
    branch: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    full_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    user: Mapped["User"] = relationship(back_populates="employee")
    organization: Mapped["Organization"] = relationship(back_populates="employees")
    department: Mapped[Optional["Department"]] = relationship(
        "Department", foreign_keys=[department_id], back_populates="employees"
    )
    teams: Mapped[List["Team"]] = relationship(secondary=team_members, back_populates="members")
    projects: Mapped[List["Project"]] = relationship(secondary=project_members, back_populates="members")
    assigned_tasks: Mapped[List["Task"]] = relationship(
        "Task", secondary=task_assignees, back_populates="assignees"
    )

    @property
    def full_name(self) -> str:
        return self.user.full_name if self.user else "Unknown"
        
    @property
    def email(self) -> str:
        return self.user.email if self.user else ""



class Team(Base):
    __tablename__ = "teams"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    organization_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"))
    department_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("departments.id"), nullable=True)
    lead_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("employees.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    organization: Mapped["Organization"] = relationship(back_populates="teams")
    department: Mapped[Optional["Department"]] = relationship(back_populates="teams")
    members: Mapped[List["Employee"]] = relationship(secondary=team_members, back_populates="teams")


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    organization_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"))
    status: Mapped[ProjectStatus] = mapped_column(Enum(ProjectStatus), default=ProjectStatus.planning)
    priority: Mapped[Priority] = mapped_column(Enum(Priority), default=Priority.medium)
    work_mode: Mapped[ProjectWorkMode] = mapped_column(Enum(ProjectWorkMode), default=ProjectWorkMode.standard)
    manager_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("employees.id"), nullable=True)
    start_date: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    target_date: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    created_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    organization: Mapped["Organization"] = relationship(back_populates="projects")
    manager: Mapped[Optional["Employee"]] = relationship(foreign_keys=[manager_id])
    members: Mapped[List["Employee"]] = relationship(secondary=project_members, back_populates="projects")
    tasks: Mapped[List["Task"]] = relationship("Task", back_populates="project", cascade="all, delete-orphan")
    milestones: Mapped[List["Milestone"]] = relationship("Milestone", back_populates="project", cascade="all, delete-orphan")


class Milestone(Base):
    __tablename__ = "milestones"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(Integer, ForeignKey("projects.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    target_date: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[MilestoneStatus] = mapped_column(Enum(MilestoneStatus), default=MilestoneStatus.upcoming)
    owner_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("employees.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    project: Mapped["Project"] = relationship(back_populates="milestones")
    owner: Mapped[Optional["Employee"]] = relationship()
    tasks: Mapped[List["Task"]] = relationship("Task", back_populates="milestone")


class Task(Base):
    __tablename__ = "tasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    
    # Roster/CSV Format Fields
    action_id: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    product: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    area_module: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    primary_owner: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    primary_role: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    supporting_owner_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("employees.id", ondelete="SET NULL"), nullable=True)
    supporting_owner_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    dependency_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    project_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=True)
    project_task_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    status: Mapped[TaskStatus] = mapped_column(Enum(TaskStatus), default=TaskStatus.not_started)
    priority: Mapped[Priority] = mapped_column(Enum(Priority), default=Priority.medium)
    task_type: Mapped[Optional[TaskType]] = mapped_column(Enum(TaskType), nullable=True)
    # Note: assignee_id is kept for backward compatibility with raw SQL queries temporarily, 
    # but the primary way to interact is via the assignees relationship.
    assignee_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("employees.id", ondelete="SET NULL"), nullable=True)
    parent_task_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("tasks.id"), nullable=True)
    milestone_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("milestones.id", ondelete="SET NULL"), nullable=True)
    sprint_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    start_date: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    due_date: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    estimated_hours: Mapped[Optional[float]] = mapped_column(nullable=True)
    position: Mapped[int] = mapped_column(Integer, default=0)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Rework tracking
    rework_count: Mapped[int] = mapped_column(Integer, default=0)
    is_reopened: Mapped[bool] = mapped_column(Boolean, default=False)
    reopened_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    reopened_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reopen_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    project: Mapped["Project"] = relationship(back_populates="tasks")
    assignees: Mapped[List["Employee"]] = relationship(
        "Employee", secondary=task_assignees, back_populates="assigned_tasks"
    )
    # Legacy relationship for backward compatibility
    assignee: Mapped[Optional["Employee"]] = relationship(
        "Employee", foreign_keys=[assignee_id]
    )
    supporting_owner: Mapped[Optional["Employee"]] = relationship(
        "Employee", foreign_keys=[supporting_owner_id]
    )
    subtasks: Mapped[List["Task"]] = relationship(
        "Task", foreign_keys=[parent_task_id], back_populates="parent_task"
    )
    parent_task: Mapped[Optional["Task"]] = relationship(
        "Task", foreign_keys=[parent_task_id], back_populates="subtasks", remote_side=[id]
    )
    milestone: Mapped[Optional["Milestone"]] = relationship("Milestone", back_populates="tasks")
    watchers: Mapped[List["Employee"]] = relationship(secondary=task_watchers)
    collaborators: Mapped[List["Employee"]] = relationship(secondary=task_collaborators)
    comments: Mapped[List["TaskComment"]] = relationship(back_populates="task", cascade="all, delete-orphan")
    activity: Mapped[List["TaskActivity"]] = relationship(
        "TaskActivity", back_populates="task", cascade="all, delete-orphan"
    )
    bugs: Mapped[List["Bug"]] = relationship("Bug", back_populates="task", cascade="all, delete-orphan")
    blocking_dependencies: Mapped[List["TaskDependency"]] = relationship(
        "TaskDependency", foreign_keys="TaskDependency.source_task_id", back_populates="source_task", cascade="all, delete-orphan"
    )
    blocked_dependencies: Mapped[List["TaskDependency"]] = relationship(
        "TaskDependency", foreign_keys="TaskDependency.target_task_id", back_populates="target_task", cascade="all, delete-orphan"
    )

    @property
    def project_name(self) -> Optional[str]:
        return self.project.name if self.project else None



class TaskDependency(Base):
    __tablename__ = "task_dependencies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(Integer, ForeignKey("projects.id", ondelete="CASCADE"))
    source_task_id: Mapped[int] = mapped_column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"))
    target_task_id: Mapped[int] = mapped_column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"))
    dependency_type: Mapped[DependencyType] = mapped_column(Enum(DependencyType), default=DependencyType.blocks)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    created_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)

    source_task: Mapped["Task"] = relationship("Task", foreign_keys=[source_task_id], back_populates="blocking_dependencies")
    target_task: Mapped["Task"] = relationship("Task", foreign_keys=[target_task_id], back_populates="blocked_dependencies")



class TaskComment(Base):
    __tablename__ = "task_comments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    task_id: Mapped[int] = mapped_column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"))
    author_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    task: Mapped["Task"] = relationship(back_populates="comments")


class TaskActivity(Base):
    """Append-only activity log for task lifecycle events."""
    __tablename__ = "task_activity"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    task_id: Mapped[int] = mapped_column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"))
    actor_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    # e.g. "created", "status_changed", "assigned", "priority_changed", "completed", "reopened"
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)
    # Human-readable: "Changed status from In Progress to Done"
    description: Mapped[str] = mapped_column(Text, nullable=False)
    # Optional structured diff payload
    payload: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    task: Mapped["Task"] = relationship(back_populates="activity")

# ────────────────────────────────────────────────
# TEAMS REMINDER LOGS & TRACKING
# ────────────────────────────────────────────────

class TeamsActivityLog(Base):
    __tablename__ = "activity_log"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    timestamp: Mapped[str] = mapped_column(String(100), nullable=False)
    event: Mapped[str] = mapped_column(String(255), nullable=False)
    detail: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

class ReminderHistory(Base):
    __tablename__ = "reminder_history"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    sent_at: Mapped[str] = mapped_column(String(100), nullable=False)
    assignee: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    task_count: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(50), nullable=False)
    subject: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    error_detail: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    chat_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    message_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

class PendingTeamsReply(Base):
    __tablename__ = "pending_teams_replies"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    sent_at: Mapped[str] = mapped_column(String(100), nullable=False)
    assignee: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    chat_id: Mapped[str] = mapped_column(String(255), nullable=False)
    message_id: Mapped[str] = mapped_column(String(255), nullable=False)
    recipient_user_id: Mapped[str] = mapped_column(String(255), nullable=False)
    sender_user_id: Mapped[str] = mapped_column(String(255), nullable=False)
    task_json: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(50), nullable=False, default="pending")
    reply_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    replied_at: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    sharepoint_written: Mapped[Optional[int]] = mapped_column(Integer, default=0)
    reminder_type: Mapped[Optional[str]] = mapped_column(String(50), default="morning")

class NotifiedNewTask(Base):
    __tablename__ = "notified_new_tasks"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project: Mapped[str] = mapped_column(String(255), nullable=False)
    task_name: Mapped[str] = mapped_column(String(255), nullable=False)
    assignee: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    notified_at: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

class CompletedTasksHistory(Base):
    __tablename__ = "completed_tasks_history"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project: Mapped[str] = mapped_column(String(255), nullable=False)
    task_name: Mapped[str] = mapped_column(String(255), nullable=False)
    assignee: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    completed_at: Mapped[str] = mapped_column(String(100), nullable=False)

class WeeklyTarget(Base):
    __tablename__ = "weekly_targets"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project: Mapped[str] = mapped_column(String(255), nullable=False)
    week_start_date: Mapped[datetime] = mapped_column(Date, nullable=False)
    target_milestone: Mapped[str] = mapped_column(Text, nullable=False)
    deadline: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    dependencies: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    achieved: Mapped[Optional[bool]] = mapped_column(Boolean, default=False)
    achievement_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    risks_faced: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class EmployeeSkill(Base):
    __tablename__ = "employee_skills"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_name: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    strengths: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    weaknesses: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class Holiday(Base):
    __tablename__ = "holidays"
    
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    organization_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"), nullable=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    date: Mapped[datetime] = mapped_column(Date, nullable=False)
    event_type: Mapped[Optional[str]] = mapped_column(String(50), default="holiday", nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Meeting(Base):
    __tablename__ = "meetings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    organization_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    organizer_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    platform: Mapped[str] = mapped_column(String(50), default="google_meet", nullable=False)
    meeting_link: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    location: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    start_time: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    end_time: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    attendees: Mapped[Optional[list]] = mapped_column(JSON, default=list, nullable=True)
    outlook_event_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    google_event_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    organizer: Mapped[Optional["User"]] = relationship("User")
    organization: Mapped["Organization"] = relationship("Organization")


class AccessPolicy(Base):
    __tablename__ = "access_policies"
    
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    organization_id: Mapped[int] = mapped_column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    target_type: Mapped[AccessTargetType] = mapped_column(Enum(AccessTargetType), nullable=False, index=True)
    target_id: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    rules: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    organization: Mapped["Organization"] = relationship("Organization")


class LeaveType(Base):
    __tablename__ = "leave_types"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(50), nullable=False)
    total_days: Mapped[int] = mapped_column(Integer, nullable=False)


class EmployeeLeaveBalance(Base):
    __tablename__ = "employee_leave_balances"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(Integer, ForeignKey("employees.id", ondelete="CASCADE"), nullable=False)
    leave_type_id: Mapped[int] = mapped_column(Integer, ForeignKey("leave_types.id", ondelete="CASCADE"), nullable=False)
    year: Mapped[int] = mapped_column(Integer, nullable=False)
    allocated_days: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    used_days: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    employee: Mapped["Employee"] = relationship("Employee")
    leave_type: Mapped["LeaveType"] = relationship("LeaveType")



class LeaveRequest(Base):
    __tablename__ = "leave_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(Integer, ForeignKey("employees.id", ondelete="CASCADE"), nullable=False)
    leave_type_id: Mapped[int] = mapped_column(Integer, ForeignKey("leave_types.id"), nullable=False)
    start_date: Mapped[datetime] = mapped_column(Date, nullable=False)
    end_date: Mapped[datetime] = mapped_column(Date, nullable=False)
    reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    attachment_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="Pending")
    applied_at: Mapped[Optional[datetime]] = mapped_column(DateTime, default=datetime.utcnow)
    reviewed_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("employees.id"), nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    employee: Mapped["Employee"] = relationship("Employee", foreign_keys=[employee_id])
    leave_type: Mapped["LeaveType"] = relationship("LeaveType")
    reviewer: Mapped[Optional["Employee"]] = relationship("Employee", foreign_keys=[reviewed_by])


class BugStatus(str, enum.Enum):
    open = "open"
    in_progress = "in_progress"
    fixed = "fixed"
    reopened = "reopened"
    qa_verified = "qa_verified"
    on_hold = "on_hold"
    deferred = "deferred"
    closed = "closed"
class Bug(Base):
    __tablename__ = "bugs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    bug_id: Mapped[str] = mapped_column(String(50), nullable=False, unique=True, index=True)
    task_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=True)
    project_id: Mapped[int] = mapped_column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    module: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    environment: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    product_type: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    issue_type: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, default="Bug")
    
    priority: Mapped[Priority] = mapped_column(Enum(Priority), default=Priority.medium)
    teams_involved: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    
    assignee_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("employees.id", ondelete="SET NULL"), nullable=True)
    reported_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("employees.id", ondelete="SET NULL"), nullable=True)
    
    status: Mapped[BugStatus] = mapped_column(Enum(BugStatus), default=BugStatus.open)
    developer_status: Mapped[Optional[str]] = mapped_column(String(50), default="open")
    
    eta: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    closed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    evidence_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    
    # New fields for Excel Mapping
    assignee_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    reported_by_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    qa_comments: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    remarks_from_dev_team: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    remarks_from_be_team: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    delayed_status: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    task: Mapped["Task"] = relationship("Task", back_populates="bugs")
    project: Mapped["Project"] = relationship("Project")
    assignee: Mapped[Optional["Employee"]] = relationship("Employee", foreign_keys=[assignee_id])
    reported_by: Mapped[Optional["Employee"]] = relationship("Employee", foreign_keys=[reported_by_id])
    comments: Mapped[List["BugComment"]] = relationship("BugComment", back_populates="bug", cascade="all, delete-orphan")

    @property
    def project_name(self) -> Optional[str]:
        if hasattr(self, "_project_name") and self._project_name is not None:
            return self._project_name
        return self.project.name if self.project else None

    @project_name.setter
    def project_name(self, value: Optional[str]):
        self._project_name = value




class BugComment(Base):
    __tablename__ = "bug_comments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    bug_id: Mapped[int] = mapped_column(Integer, ForeignKey("bugs.id", ondelete="CASCADE"), nullable=False)
    author_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    bug: Mapped["Bug"] = relationship("Bug", back_populates="comments")
    author: Mapped["User"] = relationship("User")



# ────────────────────────────────────────────────
# INTERN LEARNING MODELS
# ────────────────────────────────────────────────

learning_log_skills = Table(
    "learning_log_skills",
    Base.metadata,
    Column("learning_log_id", Integer, ForeignKey("intern_learning_logs.id", ondelete="CASCADE"), primary_key=True),
    Column("skill_id", Integer, ForeignKey("skills.id", ondelete="CASCADE"), primary_key=True),
)

class Skill(Base):
    __tablename__ = "skills"
    
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)


class InternLearningLog(Base):
    __tablename__ = "intern_learning_logs"
    
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    intern_id: Mapped[int] = mapped_column(Integer, ForeignKey("employees.id", ondelete="CASCADE"), nullable=False)
    department_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("departments.id", ondelete="SET NULL"), nullable=True)
    project_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    team_involved: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    task_name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    start_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    completion_date: Mapped[Optional[datetime]] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="To Do")
    completion_percentage: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    intern: Mapped["Employee"] = relationship("Employee", foreign_keys=[intern_id])
    department: Mapped[Optional["Department"]] = relationship("Department")
    skills: Mapped[List["Skill"]] = relationship("Skill", secondary=learning_log_skills)


class LearningMaterial(Base):
    __tablename__ = "learning_materials"
    
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    department_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("departments.id", ondelete="CASCADE"), nullable=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    file_type: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    file_url: Mapped[str] = mapped_column(Text, nullable=False)
    uploaded_by: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    department: Mapped[Optional["Department"]] = relationship("Department")
    uploader: Mapped[Optional["User"]] = relationship("User", foreign_keys=[uploaded_by])
