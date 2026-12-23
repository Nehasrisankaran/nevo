from typing import List, Optional
from fastapi import APIRouter, Depends, status, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.models import User
from app.performance.schemas.goals import (
    GoalCreate, GoalUpdate, GoalResponse, GoalProgressUpdate, GoalStatusUpdate,
    GoalAlignmentCreate, GoalAlignmentResponse
)
from app.performance.services.goals import GoalService, GoalAlignmentService
from app.performance.models.performance import GoalLevel

router = APIRouter(prefix="/performance/goals", tags=["goals"])


@router.post("", response_model=GoalResponse, status_code=status.HTTP_201_CREATED)
def create_goal(
    goal_in: GoalCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = GoalService(db)
    return service.create_goal(current_user, goal_in)


@router.get("", response_model=List[GoalResponse])
def get_goals(
    level: Optional[GoalLevel] = Query(None),
    owner_id: Optional[int] = Query(None),
    department_id: Optional[int] = Query(None),
    status_val: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = GoalService(db)
    return service.get_goals(
        user=current_user,
        level=level,
        owner_id=owner_id,
        department_id=department_id,
        status_val=status_val
    )


@router.get("/{goal_id}", response_model=GoalResponse)
def get_goal(
    goal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = GoalService(db)
    return service.get_goal(current_user, goal_id)


@router.patch("/{goal_id}", response_model=GoalResponse)
def update_goal(
    goal_id: int,
    goal_in: GoalUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = GoalService(db)
    return service.update_goal(current_user, goal_id, goal_in)


@router.patch("/{goal_id}/progress", response_model=GoalResponse)
def update_goal_progress(
    goal_id: int,
    progress_in: GoalProgressUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = GoalService(db)
    return service.update_progress(current_user, goal_id, progress_in)


@router.patch("/{goal_id}/status", response_model=GoalResponse)
def update_goal_status(
    goal_id: int,
    status_in: GoalStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = GoalService(db)
    return service.change_status(current_user, goal_id, status_in)


@router.delete("/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(
    goal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = GoalService(db)
    service.delete_goal(current_user, goal_id)


# Alignments
@router.post("/{goal_id}/alignments", response_model=GoalAlignmentResponse, status_code=status.HTTP_201_CREATED)
def align_goal(
    goal_id: int,
    alignment_in: GoalAlignmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = GoalAlignmentService(db)
    return service.align_goal(current_user, goal_id, alignment_in)


@router.get("/{goal_id}/alignments", response_model=List[GoalAlignmentResponse])
def get_goal_alignments(
    goal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = GoalAlignmentService(db)
    return service.get_alignments(current_user, goal_id)


@router.delete("/{goal_id}/alignments/{alignment_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_goal_alignment(
    goal_id: int,
    alignment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = GoalAlignmentService(db)
    service.remove_alignment(current_user, goal_id, alignment_id)
