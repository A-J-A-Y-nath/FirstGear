"""FirstGear FastAPI backend entry point for Windows PostgreSQL deployment.

Note: In this browser-preview sandbox (Node.js runtime without pip/PostgreSQL),
the live preview executes the equivalent REST API in `/server.ts`. This module
provides the clean PostgreSQL/FastAPI entry structure for local Windows hosting.
"""
import os
from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="FirstGear Driving School API",
    version="1.0.0",
    description="REST API foundation for PostgreSQL + SQLAlchemy + Alembic deployment on Windows 10/11.",
)

raw_origins = os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173")
origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/v1/health")
def health_check():
    return {
        "status": "ok",
        "service": "FirstGear FastAPI",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
