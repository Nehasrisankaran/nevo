from fastapi import APIRouter, Depends, Query, status, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session
from datetime import date, datetime
from typing import Optional

from app.db.session import get_db
from app.core.deps import get_current_active_user
from app.models.models import User
from app.performance.schemas.performance_report import PerformanceReportContext, OrganizationPerformanceContext
from app.performance.services.performance_report import PerformanceReportAggregationService
from app.performance.reports.generator import PerformanceReportPDFGenerator

router = APIRouter(prefix="/performance", tags=["performance-reports"])

@router.get("/me", response_model=PerformanceReportContext)
def get_my_performance(
    start_date: date = Query(..., description="Start of review period"),
    end_date: date = Query(..., description="End of review period"),
    report_id: Optional[int] = Query(None, description="Optional report ID to fetch AI insights"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = PerformanceReportAggregationService(db)
    if not current_user.employee:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="User is not linked to an employee profile")
        
    return service.get_employee_performance_context(
        current_user,
        current_user.employee.id,
        start_date,
        end_date,
        report_id
    )

@router.get("/employees/{employee_id}", response_model=PerformanceReportContext)
def get_employee_performance(
    employee_id: int,
    start_date: date = Query(...),
    end_date: date = Query(...),
    report_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = PerformanceReportAggregationService(db)
    return service.get_employee_performance_context(
        current_user,
        employee_id,
        start_date,
        end_date,
        report_id
    )

@router.get("/employees/{employee_id}/report.pdf")
def get_employee_performance_pdf(
    employee_id: int,
    start_date: date = Query(...),
    end_date: date = Query(...),
    report_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = PerformanceReportAggregationService(db)
    context = service.get_employee_performance_context(
        current_user,
        employee_id,
        start_date,
        end_date,
        report_id
    )
    generator = PerformanceReportPDFGenerator()
    pdf_bytes = generator.generate_employee_report(context)
    
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=performance_report_{employee_id}.pdf"}
    )

@router.get("/organization", response_model=OrganizationPerformanceContext)
def get_organization_performance(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = PerformanceReportAggregationService(db)
    return service.get_organization_performance_context(current_user)

@router.get("/organization/report.pdf")
def get_organization_performance_pdf(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user)
):
    service = PerformanceReportAggregationService(db)
    context = service.get_organization_performance_context(current_user)
    
    generator = PerformanceReportPDFGenerator()
    pdf_bytes = generator.generate_organization_report(context)
    
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=organization_performance_report.pdf"}
    )
