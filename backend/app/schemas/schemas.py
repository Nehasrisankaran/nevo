from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, model_validator

from app.models.models import (
    ProjectStatus, ProjectWorkMode, Priority,
    TaskStatus, EmploymentStatus
)


# ── Organization ──────────────────────────────────────────
class OrganizationCreate(BaseModel):
    name: str
    slug: str
    industry: Optional[str] = None
    website: Optional[str] = None


class OrganizationRead(BaseModel):
    settings: Optional[dict] = None
    id: int
    name: str
    slug: str
    industry: Optional[str]
    website: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


# ── Department ────────────────────────────────────────────
class DepartmentCreate(BaseModel):
    name: str
    code: Optional[str] = None
    description: Optional[str] = None
    organization_id: int
    head_employee_id: Optional[int] = None
    status: Optional[str] = 'active'

class DepartmentUpdate(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    description: Optional[str] = None
    head_employee_id: Optional[int] = None
    status: Optional[str] = None

class DepartmentRead(BaseModel):
    id: int
    name: str
    code: Optional[str] = None
    description: Optional[str]
    organization_id: int
    head_employee_id: Optional[int] = None
    status: str
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ── Employee ──────────────────────────────────────────────
class EmployeeCreate(BaseModel):
    user_id: int
    organization_id: int
    department_id: Optional[int] = None
    employee_code: Optional[str] = None
    designation: Optional[str] = None
    phone: Optional[str] = None
    location: Optional[str] = None
    date_joined: Optional[str] = None
    employee_type: Optional[str] = None
    dob: Optional[str] = None
    blood_group: Optional[str] = None
    personal_email: Optional[str] = None
    emergency_contact: Optional[str] = None
    permanent_address: Optional[str] = None
    branch: Optional[str] = None
    reporting_manager_id: Optional[int] = None
    status: Optional[str] = None


class TeamSummaryRead(BaseModel):
    id: int
    name: str

    class Config:
        from_attributes = True

class EmployeeRead(BaseModel):
    id: int
    user_id: int
    organization_id: int
    department_id: Optional[int]
    employee_code: Optional[str]
    designation: Optional[str]
    phone: Optional[str]
    location: Optional[str]
    status: EmploymentStatus
    date_joined: Optional[str]
    employee_type: Optional[str]
    dob: Optional[str]
    blood_group: Optional[str]
    personal_email: Optional[str]
    emergency_contact: Optional[str]
    permanent_address: Optional[str]
    branch: Optional[str]
    is_external: bool = False

    created_at: datetime
    # Nested & Calculated fields
    full_name: Optional[str] = None
    email: Optional[str] = None
    role: Optional[str] = None
    avatar_url: Optional[str] = None
    department_name: Optional[str] = None
    manager_id: Optional[int] = None
    manager_name: Optional[str] = None
    teams: List[TeamSummaryRead] = []
    active_tasks_count: int = 0
    completed_tasks_count: int = 0
    overdue_tasks_count: int = 0
    active_projects_count: int = 0
    estimated_hours: float = 0.0
    workload_percentage: int = 0
    workload_status: str = "Healthy"

    class Config:
        from_attributes = True


# ── Team ──────────────────────────────────────────────────
class TeamMemberRead(BaseModel):
    id: int
    full_name: Optional[str] = None
    email: Optional[str] = None
    designation: Optional[str] = None
    avatar_url: Optional[str] = None
    status: Optional[str] = None

class TeamCreate(BaseModel):
    name: str
    description: Optional[str] = None
    organization_id: int
    department_id: Optional[int] = None
    lead_id: Optional[int] = None
    member_ids: Optional[List[int]] = []


class TeamRead(BaseModel):
    id: int
    name: str
    description: Optional[str]
    organization_id: int
    department_id: Optional[int]
    lead_id: Optional[int] = None
    created_at: datetime
    member_count: int = 0
    members: List[TeamMemberRead] = []

    class Config:
        from_attributes = True


# ── Project ───────────────────────────────────────────────
class ProjectCreate(BaseModel):
    name: str
    description: Optional[str] = None
    organization_id: int
    priority: Priority = Priority.medium
    work_mode: ProjectWorkMode = ProjectWorkMode.standard
    start_date: Optional[str] = None
    target_date: Optional[str] = None
    manager_id: Optional[int] = None
    member_ids: Optional[List[int]] = []


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    status: Optional[ProjectStatus] = None
    priority: Optional[Priority] = None
    work_mode: Optional[ProjectWorkMode] = None
    start_date: Optional[str] = None
    target_date: Optional[str] = None
    manager_id: Optional[int] = None


class ProjectRead(BaseModel):
    id: int
    name: str
    description: Optional[str]
    organization_id: int
    status: ProjectStatus
    priority: Priority
    work_mode: ProjectWorkMode
    start_date: Optional[str]
    target_date: Optional[str]
    manager_id: Optional[int]
    created_at: datetime
    updated_at: datetime
    task_count: Optional[int] = 0
    completed_task_count: Optional[int] = 0

    class Config:
        from_attributes = True


# ── Milestone ────────────────────────────────────────────
class MilestoneCreate(BaseModel):
    name: str
    description: Optional[str] = None
    target_date: str
    owner_id: Optional[int] = None

class MilestoneUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    target_date: Optional[str] = None
    status: Optional[str] = None
    owner_id: Optional[int] = None

class MilestoneRead(BaseModel):
    id: int
    project_id: int
    name: str
    description: Optional[str] = None
    target_date: str
    status: str
    owner_id: Optional[int] = None
    owner_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    total_tasks_count: int = 0
    completed_tasks_count: int = 0
    progress_percentage: int = 0

    class Config:
        from_attributes = True


# ── Task Dependency ──────────────────────────────────────
class TaskDependencyCreate(BaseModel):
    source_task_id: int
    target_task_id: int
    dependency_type: str = "blocks"

class TaskDependencyRead(BaseModel):
    id: int
    project_id: int
    source_task_id: int
    target_task_id: int
    dependency_type: str
    source_task_title: Optional[str] = None
    target_task_title: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class TaskScheduleUpdate(BaseModel):
    start_date: Optional[str] = None
    due_date: Optional[str] = None
    estimated_hours: Optional[float] = None


# ── Task ──────────────────────────────────────────────────
class TaskCreate(BaseModel):
    title: str
    description: Optional[str] = None
    project_id: Optional[int] = None   # injected from URL path in route
    status: TaskStatus = TaskStatus.not_started
    priority: Priority = Priority.medium
    assignee_id: Optional[int] = None
    assignee_ids: Optional[List[int]] = []
    parent_task_id: Optional[int] = None
    milestone_id: Optional[int] = None
    start_date: Optional[str] = None
    due_date: Optional[str] = None
    estimated_hours: Optional[float] = None
    
    # CSV Roster Fields
    action_id: Optional[str] = None
    product: Optional[str] = None
    area_module: Optional[str] = None
    primary_owner: Optional[str] = None
    primary_role: Optional[str] = None
    supporting_owner_id: Optional[int] = None
    supporting_owner_name: Optional[str] = None
    dependency_notes: Optional[str] = None


class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[TaskStatus] = None
    priority: Optional[Priority] = None
    assignee_id: Optional[int] = None
    assignee_ids: Optional[List[int]] = None
    parent_task_id: Optional[int] = None
    milestone_id: Optional[int] = None
    start_date: Optional[str] = None
    due_date: Optional[str] = None
    estimated_hours: Optional[float] = None
    position: Optional[int] = None
    completed_at: Optional[datetime] = None
    reopen_reason: Optional[str] = None
    
    # CSV Roster Fields
    action_id: Optional[str] = None
    product: Optional[str] = None
    area_module: Optional[str] = None
    primary_owner: Optional[str] = None
    primary_role: Optional[str] = None
    supporting_owner_id: Optional[int] = None
    supporting_owner_name: Optional[str] = None
    dependency_notes: Optional[str] = None


class AssigneeInfo(BaseModel):
    id: int
    full_name: str
    email: str
    avatar_url: Optional[str]

    class Config:
        from_attributes = True


class TaskRead(BaseModel):
    id: int
    title: str
    description: Optional[str]
    project_id: Optional[int] = None
    project_task_number: Optional[int] = None
    status: TaskStatus
    priority: Priority
    assignee_id: Optional[int]
    assignee_ids: List[int] = []
    parent_task_id: Optional[int]
    milestone_id: Optional[int] = None
    milestone_name: Optional[str] = None
    start_date: Optional[str]
    due_date: Optional[str]
    estimated_hours: Optional[float]
    position: int
    completed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    
    # CSV Roster Fields
    action_id: Optional[str] = None
    product: Optional[str] = None
    area_module: Optional[str] = None
    primary_owner: Optional[str] = None
    primary_role: Optional[str] = None
    supporting_owner_id: Optional[int] = None
    supporting_owner_name: Optional[str] = None
    dependency_notes: Optional[str] = None
    rework_count: int = 0
    is_reopened: bool = False
    reopened_at: Optional[datetime] = None
    reopened_by: Optional[int] = None
    reopen_reason: Optional[str] = None
    comment_count: Optional[int] = 0
    subtask_count: Optional[int] = 0
    completed_subtask_count: Optional[int] = 0
    assignee_name: Optional[str] = None
    assignee_avatar: Optional[str] = None
    assignees: List[AssigneeInfo] = []
    project_name: Optional[str] = None
    project_manager_user_id: Optional[int] = None
    # Scheduling & ETA metadata
    eta_status: str = "on_track"
    eta_date: Optional[str] = None
    is_overdue: bool = False
    blocked_by_task_ids: List[int] = []
    blocking_task_ids: List[int] = []

    class Config:
        from_attributes = True



# ── Task Comment ─────────────────────────────────────────
class TaskCommentCreate(BaseModel):
    content: str


class TaskCommentUpdate(BaseModel):
    content: str


class TaskCommentRead(BaseModel):
    id: int
    task_id: int
    author_id: int
    content: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    author_name: Optional[str] = None

    class Config:
        from_attributes = True


# ── Task Activity ─────────────────────────────────────────
class TaskActivityRead(BaseModel):
    id: int
    task_id: int
    actor_id: int
    actor_name: Optional[str] = None
    event_type: str
    description: str
    payload: Optional[dict] = None
    created_at: datetime

    class Config:
        from_attributes = True

# ── Teams Reminder & Tracking ─────────────────────────────
class TeamsActivityLogRead(BaseModel):
    id: int
    timestamp: str
    event: str
    detail: Optional[str] = None
    class Config: from_attributes = True

class ReminderHistoryRead(BaseModel):
    id: int
    sent_at: str
    assignee: str
    email: str
    task_count: int
    status: str
    subject: Optional[str] = None
    error_detail: Optional[str] = None
    chat_id: Optional[str] = None
    message_id: Optional[str] = None
    class Config: from_attributes = True

class PendingTeamsReplyRead(BaseModel):
    id: int
    sent_at: str
    assignee: str
    email: str
    chat_id: str
    message_id: str
    recipient_user_id: str
    sender_user_id: str
    task_json: str
    status: str
    reply_text: Optional[str] = None
    replied_at: Optional[str] = None
    sharepoint_written: Optional[int] = 0
    reminder_type: Optional[str] = None
    class Config: from_attributes = True

class NotifiedNewTaskRead(BaseModel):
    id: int
    project: str
    task_name: str
    assignee: str
    email: Optional[str] = None
    notified_at: str
    description: Optional[str] = None
    class Config: from_attributes = True

class CompletedTasksHistoryRead(BaseModel):
    id: int
    project: str
    task_name: str
    assignee: str
    description: Optional[str] = None
    completed_at: str
    class Config: from_attributes = True

class WeeklyTargetRead(BaseModel):
    id: int
    project: str
    week_start_date: datetime
    target_milestone: str
    deadline: Optional[datetime] = None
    dependencies: Optional[str] = None
    achieved: Optional[bool] = False
    achievement_notes: Optional[str] = None
    risks_faced: Optional[str] = None
    created_at: datetime
    class Config: from_attributes = True

class EmployeeSkillRead(BaseModel):
    id: int
    employee_name: str
    strengths: Optional[str] = None
    weaknesses: Optional[str] = None
    created_at: datetime
    class Config: from_attributes = True

# ── Holiday / Events ──────────────────────────────────────
from datetime import date

class HolidayCreate(BaseModel):
    name: str
    date: date
    event_type: Optional[str] = "holiday"
    description: Optional[str] = None

class HolidayRead(BaseModel):
    id: int
    organization_id: Optional[int] = None
    name: str
    date: date
    event_type: Optional[str] = "holiday"
    description: Optional[str] = None
    created_at: datetime
    class Config: from_attributes = True


from app.models.models import Priority, BugStatus

class BugCommentBase(BaseModel):
    content: str

class BugCommentCreate(BugCommentBase):
    pass

class BugCommentRead(BugCommentBase):
    id: int
    bug_id: int
    author_id: int
    created_at: datetime
    updated_at: datetime
    class Config: from_attributes = True


class BugBase(BaseModel):
    title: str
    module: Optional[str] = None
    description: str
    environment: Optional[str] = None
    product_type: Optional[str] = None
    issue_type: Optional[str] = None
    priority: Optional[Priority] = Priority.medium
    issue_type: Optional[str] = "Bug"
    teams_involved: Optional[str] = None
    assignee_id: Optional[int] = None
    eta: Optional[str] = None
    evidence_url: Optional[str] = None

class BugCreate(BugBase):
    project_id: int
    task_id: Optional[int] = None

class BugUpdate(BaseModel):
    title: Optional[str] = None
    environment: Optional[str] = None
    product_type: Optional[str] = None
    issue_type: Optional[str] = None
    module: Optional[str] = None
    description: Optional[str] = None
    issue_type: Optional[str] = None
    steps_to_reproduce: Optional[str] = None
    actual_result: Optional[str] = None
    expected_result: Optional[str] = None
    priority: Optional[Priority] = None
    teams_involved: Optional[str] = None
    assignee_id: Optional[int] = None
    status: Optional[BugStatus] = None
    developer_status: Optional[str] = None
    eta: Optional[str] = None
    evidence_url: Optional[str] = None
    delayed_status: Optional[str] = None

class BugAssigneeRead(BaseModel):
    id: int
    full_name: Optional[str] = None
    email: Optional[str] = None
    avatar_url: Optional[str] = None
    designation: Optional[str] = None

    class Config:
        from_attributes = True


class BugRead(BugBase):
    id: int
    bug_id: str
    task_id: Optional[int] = None
    project_id: int
    project_name: Optional[str] = None
    assignee_name: Optional[str] = None
    assignee: Optional[BugAssigneeRead] = None
    reported_by_id: Optional[int] = None
    status: BugStatus
    developer_status: Optional[str] = "open"
    created_at: datetime
    updated_at: datetime
    closed_at: Optional[datetime] = None
    comments: List[BugCommentRead] = []

    @model_validator(mode="after")
    def populate_assignee_details(self):
        if not self.assignee_name and self.assignee and self.assignee.full_name:
            self.assignee_name = self.assignee.full_name
        return self

    class Config:
        from_attributes = True


# ── Intern Learning ───────────────────────────────────────

class SkillBase(BaseModel):
    name: str

class SkillRead(SkillBase):
    id: int

    class Config: from_attributes = True

class InternLearningLogCreate(BaseModel):
    intern_id: Optional[int] = None
    project_name: Optional[str] = None
    team_involved: Optional[str] = None
    task_name: str
    description: Optional[str] = None
    department_id: Optional[int] = None
    start_date: Optional[date] = None
    completion_date: Optional[date] = None
    status: Optional[str] = "To Do"
    completion_percentage: Optional[int] = 0
    skill_names: Optional[List[str]] = []

class InternLearningLogUpdate(BaseModel):
    project_name: Optional[str] = None
    team_involved: Optional[str] = None
    task_name: Optional[str] = None
    description: Optional[str] = None
    department_id: Optional[int] = None
    start_date: Optional[date] = None
    completion_date: Optional[date] = None
    status: Optional[str] = None
    completion_percentage: Optional[int] = None
    skill_names: Optional[List[str]] = None

class InternLearningLogRead(BaseModel):
    id: int
    intern_id: int
    department_id: Optional[int] = None
    project_name: Optional[str] = None
    team_involved: Optional[str] = None
    task_name: str
    description: Optional[str] = None
    start_date: Optional[date] = None
    completion_date: Optional[date] = None
    status: str
    completion_percentage: int
    created_at: datetime
    updated_at: datetime
    skills: List[SkillRead] = []
    intern_name: Optional[str] = None

    class Config: from_attributes = True

class LearningMaterialCreate(BaseModel):
    title: str
    file_type: Optional[str] = None
    file_url: str
    department_id: Optional[int] = None

class LearningMaterialRead(BaseModel):
    id: int
    department_id: Optional[int] = None
    title: str
    file_type: Optional[str] = None
    file_url: str
    uploaded_by: Optional[int] = None
    created_at: datetime

    class Config: from_attributes = True

