from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import oauth2_scheme, decode_token
from app.db.session import get_db
from app.models.models import User, UserRole, AccessPolicy, AccessTargetType


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    payload = decode_token(token)
    if payload.get("type") != "access":
        raise HTTPException(status_code=401, detail="Invalid token type")
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found or inactive")
    return user


def get_current_active_user(current_user: User = Depends(get_current_user)) -> User:
    if not current_user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    return current_user


class RequireAccess:
    """
    FastAPI Dependency to check the unified AccessPolicy table.
    Usage: @router.get("/something", dependencies=[Depends(RequireAccess("projects", "view"))])
    """
    def __init__(self, module: str, action: str):
        self.module = module
        self.action = action

    def __call__(self, current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
        # Super admins bypass all checks
        if current_user.role in [UserRole.super_admin]:
            return True
            
        org_id = current_user.organization_id
        if not org_id:
            raise HTTPException(status_code=403, detail="No organization assigned")
            
        # 1. Check Global Module Switch
        module_policy = db.query(AccessPolicy).filter(
            AccessPolicy.organization_id == org_id,
            AccessPolicy.target_type == AccessTargetType.module,
            AccessPolicy.target_id == self.module
        ).first()
        
        # If the module is globally disabled, deny everyone
        if module_policy and not module_policy.rules.get("is_active", True):
            raise HTTPException(status_code=403, detail=f"Module {self.module} is disabled globally.")
            
        # 2. Check User Override
        user_policy = db.query(AccessPolicy).filter(
            AccessPolicy.organization_id == org_id,
            AccessPolicy.target_type == AccessTargetType.user,
            AccessPolicy.target_id == str(current_user.id)
        ).first()
        
        if user_policy:
            mod_rules = user_policy.rules.get(self.module, [])
            if self.action in mod_rules:
                return True
            if "DENY" in mod_rules:
                raise HTTPException(status_code=403, detail=f"Explicitly denied access to {self.action} on {self.module}")
                
        # 3. Check Role Policy
        role_policy = db.query(AccessPolicy).filter(
            AccessPolicy.organization_id == org_id,
            AccessPolicy.target_type == AccessTargetType.role,
            AccessPolicy.target_id == current_user.role.value
        ).first()
        
        if role_policy:
            mod_rules = role_policy.rules.get(self.module, [])
            if self.action in mod_rules:
                return True
                
        # Fallback Default: Deny if neither user override nor role grants access
        raise HTTPException(status_code=403, detail=f"Role {current_user.role.value} does not have {self.action} access to {self.module}")
