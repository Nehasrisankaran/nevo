from datetime import datetime, date, timedelta
from typing import Optional, List
import uuid
import os
import shutil
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.models import LeaveType, LeaveRequest, Employee, User, EmployeeLeaveBalance, Holiday
from app.services.teams_client import send_graph_email


router = APIRouter()


# ── Schemas ─────────────────────────────────────────────────

class LeaveTypeRead(BaseModel):
    id: int
    name: str
    total_days: int

    class Config:
        from_attributes = True


class LeaveRequestCreate(BaseModel):
    leave_type_id: int
    start_date: date
    end_date: date
    reason: Optional[str] = None
    attachment_url: Optional[str] = None


class LeaveRequestRead(BaseModel):
    id: int
    employee_id: int
    employee_name: str
    employee_email: Optional[str] = None
    leave_type_id: int
    leave_type_name: str
    start_date: date
    end_date: date
    days: int
    reason: Optional[str] = None
    attachment_url: Optional[str] = None
    status: str
    applied_at: Optional[datetime] = None
    reviewed_by_name: Optional[str] = None
    reviewed_at: Optional[datetime] = None

class LeaveBalanceRead(BaseModel):
    leave_type_id: int
    leave_type_name: str
    allocated_days: float
    used_days: float
    available_days: float


# ── Helpers ─────────────────────────────────────────────────

def _build_leave_read(db: Session, req: LeaveRequest) -> LeaveRequestRead:
    holidays = [h.date for h in db.query(Holiday).all()]
    days = 0
    curr_date = req.start_date
    while curr_date <= req.end_date:
        # Monday to Saturday (0 to 5) are working days; Sunday (6) is excluded
        if curr_date.weekday() < 6 and curr_date not in holidays:
            days += 1
        curr_date += timedelta(days=1)
        
    emp_name = req.employee.user.full_name if req.employee and req.employee.user else "Unknown"
    emp_email = req.employee.user.email if req.employee and req.employee.user else None
    lt_name = req.leave_type.name if req.leave_type else "Unknown"
    reviewer_name = None
    if req.reviewer and req.reviewer.user:
        reviewer_name = req.reviewer.user.full_name
    return LeaveRequestRead(
        id=req.id,
        employee_id=req.employee_id,
        employee_name=emp_name,
        employee_email=emp_email,
        leave_type_id=req.leave_type_id,
        leave_type_name=lt_name,
        start_date=req.start_date,
        end_date=req.end_date,
        days=days,
        reason=req.reason,
        attachment_url=req.attachment_url,
        status=req.status,
        applied_at=req.applied_at,
        reviewed_by_name=reviewer_name,
        reviewed_at=req.reviewed_at,
    )


def _get_employee_for_user(db: Session, user: User) -> Employee:
    emp = db.query(Employee).filter(Employee.user_id == user.id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="No employee profile linked to this user")
    return emp


def _get_or_create_leave_balances(db: Session, employee_id: int, year: int) -> List[EmployeeLeaveBalance]:
    balances = db.query(EmployeeLeaveBalance).filter(
        EmployeeLeaveBalance.employee_id == employee_id,
        EmployeeLeaveBalance.year == year
    ).all()
    
    existing_type_ids = {b.leave_type_id for b in balances}
    leave_types = db.query(LeaveType).all()
    
    created = False
    for lt in leave_types:
        if lt.id not in existing_type_ids:
            new_bal = EmployeeLeaveBalance(
                employee_id=employee_id,
                leave_type_id=lt.id,
                year=year,
                allocated_days=float(lt.total_days),
                used_days=0.0
            )
            db.add(new_bal)
            created = True
            
    if created:
        db.commit()
        balances = db.query(EmployeeLeaveBalance).filter(
            EmployeeLeaveBalance.employee_id == employee_id,
            EmployeeLeaveBalance.year == year
        ).all()
        
    return balances


# ── Routes ──────────────────────────────────────────────────

@router.get("/leave/types", response_model=List[LeaveTypeRead])
def list_leave_types(db: Session = Depends(get_db), _=Depends(get_current_active_user)):
    return db.query(LeaveType).all()


@router.post("/leave/requests", response_model=LeaveRequestRead, status_code=201)
def apply_leave(
    payload: LeaveRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    emp = _get_employee_for_user(db, current_user)

    # Validate leave type exists
    lt = db.query(LeaveType).filter(LeaveType.id == payload.leave_type_id).first()
    if not lt:
        raise HTTPException(status_code=400, detail="Invalid leave type")

    if payload.end_date < payload.start_date:
        raise HTTPException(status_code=400, detail="End date must be on or after start date")

    holidays = [h.date for h in db.query(Holiday).all()]
    days = 0
    curr_date = payload.start_date
    while curr_date <= payload.end_date:
        # Monday to Saturday (0 to 5) are working days; Sunday (6) is excluded
        if curr_date.weekday() < 6 and curr_date not in holidays:
            days += 1
        curr_date += timedelta(days=1)
        
    if days == 0:
        raise HTTPException(status_code=400, detail="Leave duration must be at least 1 working day (excluding Sundays and holidays)")

    overlapping = db.query(LeaveRequest).filter(
        LeaveRequest.employee_id == emp.id,
        LeaveRequest.status.in_(["Pending", "Approved"]),
        LeaveRequest.start_date <= payload.end_date,
        LeaveRequest.end_date >= payload.start_date
    ).first()
    if overlapping:
        raise HTTPException(status_code=400, detail="You already have a leave request during this period")

    curr_year = payload.start_date.year
    balance = db.query(EmployeeLeaveBalance).filter(
        EmployeeLeaveBalance.employee_id == emp.id,
        EmployeeLeaveBalance.leave_type_id == payload.leave_type_id,
        EmployeeLeaveBalance.year == curr_year
    ).first()
    
    if not balance:
        balance = EmployeeLeaveBalance(
            employee_id=emp.id,
            leave_type_id=payload.leave_type_id,
            year=curr_year,
            allocated_days=float(lt.total_days),
            used_days=0.0
        )
        db.add(balance)
        db.commit()
        db.refresh(balance)
    
    # As per policy: Any leave availed in excess of entitlement is treated as Leave Without Pay (LOP).
    # We do not block the request here. HR/Manager can approve it, and the excess is LOP.
    # if (balance.used_days + days) > balance.allocated_days:
    #     pass

    req = LeaveRequest(
        employee_id=emp.id,
        leave_type_id=payload.leave_type_id,
        start_date=payload.start_date,
        end_date=payload.end_date,
        reason=payload.reason,
        attachment_url=payload.attachment_url,
        status="Pending",
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    
    # Send email notification to test email
    try:
        test_email = os.getenv("TEST_TEAMS_EMAIL", os.getenv("TEST_EMAIL", "test@fanamdigital.com"))
        if test_email:
            emp_name = current_user.full_name
            emp_loc = (emp.location or "").lower()
            if "rasipuram" in emp_loc:
                approver = "Sathish Balakrishnan"
            elif "chennai" in emp_loc:
                approver = "Jeyahari"
            else:
                approver = "Manager"
                
            subject = f"Leave Request Applied - {emp_name}"
            content = f"<h3>Leave Request Applied</h3><p><b>{emp_name}</b> has applied for leave from <b>{payload.start_date}</b> to <b>{payload.end_date}</b>.</p><p>Assigned Approver: {approver}</p>"
            send_graph_email(subject=subject, recipient_emails=[test_email], html_content=content)
    except Exception as e:
        print(f"Failed to send leave email: {e}")
        
    return _build_leave_read(db, req)


@router.get("/leave/requests/my", response_model=List[LeaveRequestRead])
def my_leave_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    emp = _get_employee_for_user(db, current_user)
    requests = (
        db.query(LeaveRequest)
        .filter(LeaveRequest.employee_id == emp.id)
        .order_by(LeaveRequest.applied_at.desc())
        .all()
    )
    return [_build_leave_read(db, r) for r in requests]


@router.get("/leave/requests/pending", response_model=List[LeaveRequestRead])
def pending_leave_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    role_val = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role
    if role_val not in ("admin", "super_admin", "manager", "hr"):
        raise HTTPException(status_code=403, detail="Not authorized")
    requests = (
        db.query(LeaveRequest)
        .filter(LeaveRequest.status == "Pending")
        .order_by(LeaveRequest.applied_at.desc())
        .all()
    )
    return [_build_leave_read(db, r) for r in requests]


@router.get("/leave/requests/all", response_model=List[LeaveRequestRead])
def all_leave_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    role_val = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role
    if role_val not in ("admin", "super_admin", "manager", "hr"):
        raise HTTPException(status_code=403, detail="Not authorized")
    requests = (
        db.query(LeaveRequest)
        .order_by(LeaveRequest.applied_at.desc())
        .all()
    )
    return [_build_leave_read(db, r) for r in requests]


@router.patch("/leave/requests/{request_id}/approve", response_model=LeaveRequestRead)
def approve_leave(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    role_val = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role
    if role_val not in ("admin", "super_admin", "manager", "hr"):
        raise HTTPException(status_code=403, detail="Not authorized")
    
    req = db.query(LeaveRequest).filter(LeaveRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Leave request not found")
        
    # Check approval routing rules
    req_emp_loc = (req.employee.location or "").lower()
    curr_user_name = current_user.full_name.lower()
    if "rasipuram" in req_emp_loc and "sathish" not in curr_user_name:
        raise HTTPException(status_code=403, detail="Rasipuram leaves must be approved by Sathish Balakrishnan")
    if "chennai" in req_emp_loc and "jeyahari" not in curr_user_name:
        raise HTTPException(status_code=403, detail="Chennai leaves must be approved by Jeyahari")
    
    req = db.query(LeaveRequest).filter(LeaveRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Leave request not found")
    if req.status != "Pending":
        raise HTTPException(status_code=400, detail=f"Request already {req.status}")

    reviewer_emp = _get_employee_for_user(db, current_user)
    req.status = "Approved"
    req.reviewed_by = reviewer_emp.id
    req.reviewed_at = datetime.utcnow()

    # Deduct balance
    curr_year = req.start_date.year
    balance = db.query(EmployeeLeaveBalance).filter(
        EmployeeLeaveBalance.employee_id == req.employee_id,
        EmployeeLeaveBalance.leave_type_id == req.leave_type_id,
        EmployeeLeaveBalance.year == curr_year
    ).first()
    
    if balance:
        holidays = [h.date for h in db.query(Holiday).all()]
        days = 0
        curr_date = req.start_date
        while curr_date <= req.end_date:
            # Monday to Saturday (0 to 5) are working days; Sunday (6) is excluded
            if curr_date.weekday() < 6 and curr_date not in holidays:
                days += 1
            curr_date += timedelta(days=1)
        balance.used_days += days

    db.commit()
    db.refresh(req)
    return _build_leave_read(db, req)


@router.patch("/leave/requests/{request_id}/reject", response_model=LeaveRequestRead)
def reject_leave(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    role_val = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role
    if role_val not in ("admin", "super_admin", "manager", "hr"):
        raise HTTPException(status_code=403, detail="Not authorized")
        
    req = db.query(LeaveRequest).filter(LeaveRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Leave request not found")
        
    # Check approval routing rules
    req_emp_loc = (req.employee.location or "").lower()
    curr_user_name = current_user.full_name.lower()
    if "rasipuram" in req_emp_loc and "sathish" not in curr_user_name:
        raise HTTPException(status_code=403, detail="Rasipuram leaves must be rejected by Sathish Balakrishnan")
    if "chennai" in req_emp_loc and "jeyahari" not in curr_user_name:
        raise HTTPException(status_code=403, detail="Chennai leaves must be rejected by Jeyahari")
    
    req = db.query(LeaveRequest).filter(LeaveRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Leave request not found")
    if req.status != "Pending":
        raise HTTPException(status_code=400, detail=f"Request already {req.status}")

    reviewer_emp = _get_employee_for_user(db, current_user)
    req.status = "Rejected"
    req.reviewed_by = reviewer_emp.id
    req.reviewed_at = datetime.utcnow()
    db.commit()
    db.refresh(req)
    return _build_leave_read(db, req)


@router.patch("/leave/requests/{request_id}/withdraw", response_model=LeaveRequestRead)
def withdraw_leave(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    emp = _get_employee_for_user(db, current_user)
    req = db.query(LeaveRequest).filter(LeaveRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Leave request not found")

    role_val = current_user.role.value if hasattr(current_user.role, 'value') else current_user.role
    is_owner = (req.employee_id == emp.id)
    is_admin = role_val in ("admin", "super_admin", "manager", "hr")

    if not (is_owner or is_admin):
        raise HTTPException(status_code=403, detail="You can only withdraw your own leave requests")

    if req.status != "Pending":
        raise HTTPException(status_code=400, detail=f"Cannot withdraw a request that is already {req.status}")

    req.status = "Withdrawn"
    req.reviewed_at = datetime.utcnow()
    db.commit()
    db.refresh(req)
    return _build_leave_read(db, req)


@router.get("/leave/balances", response_model=List[LeaveBalanceRead])
def get_leave_balances(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    emp = _get_employee_for_user(db, current_user)
    year = datetime.now().year
    balances = _get_or_create_leave_balances(db, emp.id, year)
    
    return [
        LeaveBalanceRead(
            leave_type_id=b.leave_type_id,
            leave_type_name=b.leave_type.name,
            allocated_days=b.allocated_days,
            used_days=b.used_days,
            available_days=b.allocated_days - b.used_days
        )
        for b in balances
    ]

@router.post("/leave/requests/upload")
def upload_leave_document(file: UploadFile = File(...)):
    UPLOAD_DIR = "uploads/leaves"
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    filename = f"{uuid.uuid4()}_{file.filename}"
    file_path = os.path.join(UPLOAD_DIR, filename)
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    # The frontend can use this URL to reference the file (ensure static mounting if needed)
    return {"attachment_url": f"/{file_path}"}
