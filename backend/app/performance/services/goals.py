from typing import List, Optional
from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from app.performance.models.performance import Goal, GoalAlignment, GoalLevel
from app.performance.schemas.goals import GoalCreate, GoalUpdate, GoalProgressUpdate, GoalStatusUpdate, GoalAlignmentCreate
from app.models.models import User, Employee, Department

class GoalService:
    def __init__(self, db: Session):
        self.db = db

    def _get_organization_id(self, user: User) -> int:
        if not user.organization_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="User does not belong to an organization")
        return user.organization_id

    def create_goal(self, user: User, goal_in: GoalCreate) -> Goal:
        org_id = self._get_organization_id(user)
        
        # Role-based Authorization & Validation
        if goal_in.goal_level == GoalLevel.individual:
            employee = self.db.query(Employee).filter(Employee.id == goal_in.owner_id, Employee.organization_id == org_id).first()
            if not employee:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found or does not belong to your organization")
            
            # Employee can create their own goal. Managers/Admins can create for others.
            if user.role in ["employee", "intern"]:
                if not hasattr(user, "employee") or not user.employee or user.employee.id != goal_in.owner_id:
                    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only create individual goals for yourself")
            elif user.role == "manager":
                # Must be in reporting hierarchy (simplified: direct report or self)
                if employee.reporting_manager_id != user.employee.id and user.employee.id != goal_in.owner_id:
                    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only create goals for your direct reports")
                    
        elif goal_in.goal_level == GoalLevel.department:
            department = self.db.query(Department).filter(Department.id == goal_in.department_id, Department.organization_id == org_id).first()
            if not department:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found or does not belong to your organization")
            if user.role not in ["admin", "super_admin", "hr", "manager"]:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not authorized to create department goals")
        
        elif goal_in.goal_level == GoalLevel.organization:
            if user.role not in ["admin", "super_admin", "hr"]:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only Admins or HR can create organization goals")

        # Parent Goal Validation
        if goal_in.parent_goal_id:
            parent_goal = self.db.query(Goal).filter(Goal.id == goal_in.parent_goal_id, Goal.organization_id == org_id).first()
            if not parent_goal:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent goal not found or invalid organization")
            
            if goal_in.goal_level == GoalLevel.organization:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Organization goals cannot have a parent goal")
            elif goal_in.goal_level == GoalLevel.department and parent_goal.goal_level != GoalLevel.organization:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Department goals can only be aligned to Organization goals")

        goal = Goal(
            **goal_in.dict(),
            organization_id=org_id,
            created_by_id=user.id
        )
        self.db.add(goal)
        self.db.commit()
        self.db.refresh(goal)
        
        # If parent_goal_id is provided, also create GoalAlignment
        if goal_in.parent_goal_id:
            alignment = GoalAlignment(
                child_goal_id=goal.id,
                parent_goal_id=goal.parent_goal_id,
                alignment_weight=goal.weight
            )
            self.db.add(alignment)
            self.db.commit()
            
        return goal

    def get_goal(self, user: User, goal_id: int) -> Goal:
        org_id = self._get_organization_id(user)
        goal = self.db.query(Goal).filter(Goal.id == goal_id, Goal.organization_id == org_id).first()
        if not goal:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
        return goal

    def get_goals(self, user: User, level: Optional[GoalLevel] = None, owner_id: Optional[int] = None, department_id: Optional[int] = None, status_val: Optional[str] = None) -> List[Goal]:
        org_id = self._get_organization_id(user)
        query = self.db.query(Goal).filter(Goal.organization_id == org_id)
        if level:
            query = query.filter(Goal.goal_level == level)
        if owner_id:
            query = query.filter(Goal.owner_id == owner_id)
        if department_id:
            query = query.filter(Goal.department_id == department_id)
        if status_val:
            query = query.filter(Goal.status == status_val)
        return query.all()

    def update_goal(self, user: User, goal_id: int, goal_in: GoalUpdate) -> Goal:
        goal = self.get_goal(user, goal_id)
        
        # Authorization
        if user.role in ["employee", "intern"] and goal.owner_id != getattr(user.employee, "id", None):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only modify your own goals")
        
        if goal.goal_level == GoalLevel.organization and user.role not in ["admin", "super_admin", "hr"]:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only Admins or HR can modify organization goals")
            
        if goal.goal_level == GoalLevel.department and user.role not in ["admin", "super_admin", "hr", "manager"]:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to modify department goals")
        
        update_data = goal_in.dict(exclude_unset=True)
        for field, value in update_data.items():
            setattr(goal, field, value)
            
        self.db.commit()
        self.db.refresh(goal)
        return goal

    def update_progress(self, user: User, goal_id: int, progress_in: GoalProgressUpdate) -> Goal:
        goal = self.get_goal(user, goal_id)
        
        if user.role in ["employee", "intern"] and goal.owner_id != getattr(user.employee, "id", None):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only update progress for your own goals")
            
        goal.current_value = progress_in.current_value
        if progress_in.status:
            goal.status = progress_in.status
            
        self.db.commit()
        self.db.refresh(goal)
        return goal

    def change_status(self, user: User, goal_id: int, status_in: GoalStatusUpdate) -> Goal:
        goal = self.get_goal(user, goal_id)
        goal.status = status_in.status
        self.db.commit()
        self.db.refresh(goal)
        return goal

    def delete_goal(self, user: User, goal_id: int):
        goal = self.get_goal(user, goal_id)
        
        if goal.goal_level == GoalLevel.organization and user.role not in ["admin", "super_admin", "hr"]:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete org goals")
        if goal.goal_level == GoalLevel.department and user.role not in ["admin", "super_admin", "hr", "manager"]:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete dept goals")
        if user.role in ["employee", "intern"] and goal.owner_id != getattr(user.employee, "id", None):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this goal")
            
        self.db.delete(goal)
        self.db.commit()


class GoalAlignmentService:
    def __init__(self, db: Session):
        self.db = db

    def align_goal(self, user: User, child_goal_id: int, alignment_in: GoalAlignmentCreate) -> GoalAlignment:
        goal_service = GoalService(self.db)
        child_goal = goal_service.get_goal(user, child_goal_id)
        parent_goal = goal_service.get_goal(user, alignment_in.parent_goal_id)
        
        if child_goal.goal_level not in [GoalLevel.individual, GoalLevel.department]:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only individual or department goals can be aligned to a parent goal")
        if parent_goal.goal_level != GoalLevel.organization:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Parent goal must be an organization goal")
            
        # Check if already aligned
        existing = self.db.query(GoalAlignment).filter(
            GoalAlignment.child_goal_id == child_goal_id,
            GoalAlignment.parent_goal_id == alignment_in.parent_goal_id
        ).first()
        
        if existing:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Goal is already aligned to this parent")

        alignment = GoalAlignment(
            child_goal_id=child_goal_id,
            parent_goal_id=alignment_in.parent_goal_id,
            expected_contribution=alignment_in.expected_contribution,
            alignment_weight=alignment_in.alignment_weight
        )
        self.db.add(alignment)
        self.db.commit()
        self.db.refresh(alignment)
        return alignment

    def get_alignments(self, user: User, child_goal_id: int) -> List[GoalAlignment]:
        goal_service = GoalService(self.db)
        # Just to verify ownership and tenant isolation
        child_goal = goal_service.get_goal(user, child_goal_id)
        
        return self.db.query(GoalAlignment).filter(GoalAlignment.child_goal_id == child_goal_id).all()

    def remove_alignment(self, user: User, child_goal_id: int, alignment_id: int):
        goal_service = GoalService(self.db)
        # Just to verify ownership and tenant isolation
        child_goal = goal_service.get_goal(user, child_goal_id)
        
        alignment = self.db.query(GoalAlignment).filter(
            GoalAlignment.id == alignment_id,
            GoalAlignment.child_goal_id == child_goal_id
        ).first()
        
        if not alignment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal alignment not found")
            
        self.db.delete(alignment)
        self.db.commit()
