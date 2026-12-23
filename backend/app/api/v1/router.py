from fastapi import APIRouter
from app.api.v1.routes import auth, organization, projects, people, departments, dashboard, bugs
import attendance

api_router = APIRouter(prefix="/api/v1")

api_router.include_router(auth.router)
api_router.include_router(organization.router)
api_router.include_router(projects.router)
api_router.include_router(people.router)
api_router.include_router(departments.router, prefix="/departments", tags=["departments"])
api_router.include_router(dashboard.router)
api_router.include_router(attendance.router, prefix="/attendance", tags=["attendance"])

from app.api.v1.routes import holidays, access, leave, pm_analytics, teams, learning, bugs, meetings, notifications, assistant
from app.performance.api.goals import router as goals_router
from app.performance.api.reports import router as performance_reports_router
from app.performance.api.reviews import router as performance_reviews_router
from app.performance.api.cycles import router as performance_cycles_router
from app.performance.api.signals import router as performance_signals_router

api_router.include_router(holidays.router, tags=["holidays"])
api_router.include_router(access.router, tags=["access-control"])
api_router.include_router(leave.router, tags=["leave"])
api_router.include_router(pm_analytics.router)
api_router.include_router(bugs.router, tags=["bugs"])
api_router.include_router(teams.router, prefix="/teams", tags=["teams"])
api_router.include_router(learning.router, prefix="/learning", tags=["learning"])
api_router.include_router(meetings.router)
api_router.include_router(notifications.router, prefix="/notifications", tags=["notifications"])
api_router.include_router(assistant.router)
api_router.include_router(goals_router, tags=["goals"])
api_router.include_router(performance_reports_router)
api_router.include_router(performance_reviews_router)
api_router.include_router(performance_cycles_router)
api_router.include_router(performance_signals_router)
