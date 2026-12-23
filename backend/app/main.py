from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import os

from app.api.v1.router import api_router
from app.db.session import Base, engine
import app.performance.models.performance  # Import performance models to register with Base

# Create tables on startup (use Alembic in production)
Base.metadata.create_all(bind=engine)

def _ensure_schema_columns():
    try:
        from sqlalchemy import inspect, text
        # Ensure PostgreSQL enums have all required values
        try:
            with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
                conn.execute(text("ALTER TYPE taskstatus ADD VALUE IF NOT EXISTS 'qa_analysis' BEFORE 'blocked';"))
                conn.execute(text("ALTER TYPE userrole ADD VALUE IF NOT EXISTS 'qa';"))
        except Exception as e:
            print(f"Warning: Enum update check failed: {e}")

        inspector = inspect(engine)
        with engine.connect() as conn:
            for table in Base.metadata.tables.values():
                if inspector.has_table(table.name):
                    existing_cols = {col["name"] for col in inspector.get_columns(table.name)}
                    for column in table.columns:
                        if column.name not in existing_cols:
                            col_type = column.type.compile(engine.dialect)
                            conn.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN IF NOT EXISTS "{column.name}" {col_type};'))
            conn.commit()
    except Exception as e:
        print(f"Warning: Schema column check failed: {e}")

_ensure_schema_columns()

from slowapi import _rate_limit_exceeded_handler
from slowapi.middleware import SlowAPIMiddleware
from slowapi.errors import RateLimitExceeded
from app.core.rate_limit import limiter

app = FastAPI(
    title="FANAM API",
    description="The operating system for modern companies.",
    version="1.0.0",
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

# Load allowed origins from .env (comma-separated)
# e.g. CORS_ORIGINS=http://103.x.x.x:5173,https://workmate.fanamdigital.com
_extra_origins = [
    o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()
]

_default_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://[::1]:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://[::1]:3000",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://[::1]:5174",
    "http://localhost:5175",
    "http://127.0.0.1:5175",
    "http://[::1]:5175",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_default_origins + _extra_origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|\[::1\]|.*\.cloudapp\.azure\.com|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.\d+\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from fastapi import Request
from fastapi.responses import JSONResponse

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal Server Error", "error": str(exc)},
    )

from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
import os

app.add_middleware(GZipMiddleware, minimum_size=1000)

os.makedirs("uploads/leaves", exist_ok=True)
os.makedirs("uploads/materials", exist_ok=True)
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# from teams_reminder.teams_api import router as teams_router, start_teams_reminder, stop_teams_reminder
from app.api.v1.routes.teams import start_teams_reminder, stop_teams_reminder

@app.on_event("startup")
def startup_event():
    start_teams_reminder()

@app.on_event("shutdown")
def shutdown_event():
    stop_teams_reminder()

app.include_router(api_router)
# app.include_router(teams_router, prefix="/api/teams", tags=["teams"])



@app.get("/health")
def health():
    return {"status": "ok", "service": "pmagent-api"}
