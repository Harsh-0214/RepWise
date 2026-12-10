"""FastAPI application entry point: creates the app and plugs in each group of routes."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app import auth
from app.config import get_settings
from app.errors import register_error_handlers
from app.routers import coach, exercises, metrics, progress, templates, users, workouts

app = FastAPI(title="Repwise API", version="0.3.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
register_error_handlers(app)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(exercises.router)
app.include_router(templates.router)
app.include_router(workouts.router)
app.include_router(workouts.sets_router)
app.include_router(progress.router)
app.include_router(metrics.router)
app.include_router(coach.router)


class HealthResponse(BaseModel):
    status: str


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Liveness check used by the host and uptime monitors. Does not touch the database."""
    return HealthResponse(status="ok")
