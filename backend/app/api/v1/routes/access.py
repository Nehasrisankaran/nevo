from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.models import AccessPolicy, AccessTargetType, User, UserRole

router = APIRouter(tags=["access-control"])

class AccessPolicyBase(BaseModel):
    target_type: AccessTargetType
    target_id: str
    rules: Dict[str, Any]

class AccessPolicyRead(AccessPolicyBase):
    id: int
    organization_id: int

    class Config:
        from_attributes = True

class AccessPolicyUpdateBulk(BaseModel):
    policies: List[AccessPolicyBase]


@router.get("/organizations/{org_id}/access-policies", response_model=List[AccessPolicyRead])
def get_access_policies(
    org_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_active_user)
):
    """Fetch all access policies for an organization."""
    # Allow any member of the organization (or super_admin) to read policies
    user_role_val = current_user.role.value if hasattr(current_user.role, 'value') else str(current_user.role)
    if user_role_val != "super_admin" and current_user.organization_id != org_id:
        raise HTTPException(status_code=403, detail="Not authorized to view access policies for this organization")
    policies = db.query(AccessPolicy).filter(AccessPolicy.organization_id == org_id).all()
    return policies


@router.put("/organizations/{org_id}/access-policies")
def update_access_policies(
    org_id: int, 
    payload: AccessPolicyUpdateBulk, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_active_user)
):
    """
    Upsert all access policies for an organization. 
    This receives the JSON configurations from the Admin Dashboard.
    """
    if current_user.role not in [UserRole.admin, UserRole.super_admin]:
        raise HTTPException(status_code=403, detail="Not authorized to edit access policies")
        
    # Wipe existing policies and rewrite (Upsert)
    db.query(AccessPolicy).filter(AccessPolicy.organization_id == org_id).delete()
    
    new_policies = []
    for p in payload.policies:
        new_policies.append(AccessPolicy(
            organization_id=org_id,
            target_type=p.target_type,
            target_id=p.target_id,
            rules=p.rules
        ))
        
    db.add_all(new_policies)
    db.commit()
    
    return {"status": "success", "message": "Access policies securely updated"}
