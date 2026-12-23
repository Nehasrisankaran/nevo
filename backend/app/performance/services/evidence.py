from typing import List, Optional
from datetime import datetime, date
from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from app.performance.models.performance import PerformanceEvidence
from app.performance.schemas.evidence import PerformanceEvidenceCreate
from app.models.models import User

class EvidenceService:
    def __init__(self, db: Session):
        self.db = db

    def _get_organization_id(self, user: User) -> int:
        if not user.organization_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="User does not belong to an organization")
        return user.organization_id

    def record_evidence(self, user: User, employee_id: int, evidence_in: PerformanceEvidenceCreate) -> PerformanceEvidence:
        org_id = self._get_organization_id(user)
        
        # In a real scenario, check if the current_user is authorized to record evidence for employee_id
        
        evidence = PerformanceEvidence(
            **evidence_in.dict(exclude_unset=True),
            organization_id=org_id,
            employee_id=employee_id
        )
        self.db.add(evidence)
        self.db.commit()
        self.db.refresh(evidence)
        return evidence

    def get_evidence_for_employee(
        self, 
        user: User, 
        employee_id: int, 
        start_date: Optional[date] = None, 
        end_date: Optional[date] = None
    ) -> List[PerformanceEvidence]:
        org_id = self._get_organization_id(user)
        
        query = self.db.query(PerformanceEvidence).filter(
            PerformanceEvidence.organization_id == org_id,
            PerformanceEvidence.employee_id == employee_id
        )
        
        if start_date:
            query = query.filter(PerformanceEvidence.event_date >= start_date)
        if end_date:
            query = query.filter(PerformanceEvidence.event_date <= end_date)
            
        return query.all()
