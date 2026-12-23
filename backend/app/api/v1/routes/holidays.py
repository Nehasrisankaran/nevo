from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime, date
from pydantic import BaseModel

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.models import User, Holiday

router = APIRouter(prefix="/holidays", tags=["holidays"])

# ── Schemas ─────────────────────────────────────────────────
class HolidayRead(BaseModel):
    id: int
    name: str
    date: date
    event_type: Optional[str]
    description: Optional[str]

    class Config:
        from_attributes = True

class HolidayCreate(BaseModel):
    name: str
    date: date
    event_type: Optional[str] = "holiday"
    description: Optional[str] = None

# ── Helpers ─────────────────────────────────────────────────
def _require_admin_or_manager(current_user: User):
    if current_user.role.value not in ["admin", "super_admin", "manager"]:
        raise HTTPException(status_code=403, detail="Not authorized to manage holidays")
    return current_user

# ── Routes ──────────────────────────────────────────────────
@router.get("", response_model=List[HolidayRead])
def get_all_holidays(db: Session = Depends(get_db)):
    """Return all company holidays from PostgreSQL."""
    return db.query(Holiday).order_by(Holiday.date.asc()).all()

@router.post("", response_model=HolidayRead, status_code=status.HTTP_201_CREATED)
def create_holiday(
    payload: HolidayCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    """Create a new company holiday. Only for Admin/Manager."""
    _require_admin_or_manager(current_user)
    
    existing = db.query(Holiday).filter(Holiday.date == payload.date).first()
    if existing:
        raise HTTPException(status_code=400, detail="A holiday already exists on this date")

    new_holiday = Holiday(
        name=payload.name,
        date=payload.date,
        event_type=payload.event_type,
        description=payload.description,
        organization_id=current_user.organization_id
    )
    db.add(new_holiday)
    db.commit()
    db.refresh(new_holiday)
    return new_holiday

@router.delete("/{holiday_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_holiday(
    holiday_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    """Delete an existing company holiday."""
    _require_admin_or_manager(current_user)
    
    holiday = db.query(Holiday).filter(Holiday.id == holiday_id).first()
    if not holiday:
        raise HTTPException(status_code=404, detail="Holiday not found")
        
    db.delete(holiday)
    db.commit()
    return None
