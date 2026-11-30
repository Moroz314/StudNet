from fastapi import FastAPI
from contextlib import asynccontextmanager
from sqlalchemy import text
from .database.core import engine
from .database.models import Base
from .routers import register_routers
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import logging
from .database.s3.base import create_s3_buckets

logger = logging.getLogger(__name__)


def _run_schema_migrations():
    """Idempotent column additions so existing PostgreSQL databases upgrade safely."""
    migrations = [
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS reactions JSONB DEFAULT '{}'::jsonb",
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN DEFAULT FALSE",
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMPTZ",
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS pinned_by BIGINT",
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS voice_duration INTEGER",
        "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS position INTEGER DEFAULT 0",
        "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS tags VARCHAR[] DEFAULT ARRAY[]::VARCHAR[]",
        "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS checklist JSONB DEFAULT '[]'::jsonb",
    ]
    with engine.begin() as conn:
        for sql in migrations:
            try:
                conn.execute(text(sql))
            except Exception as exc:
                logger.warning("Migration skipped (%s): %s", sql, exc)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _run_schema_migrations()
    await create_s3_buckets()
    yield


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_origin_regex=r"^https?://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_routers(app)

if __name__ == '__main__':
    uvicorn.run(
        app,
        host='0.0.0.0',
        port=8000,
    )
