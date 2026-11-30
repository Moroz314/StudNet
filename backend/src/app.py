from fastapi import FastAPI
from contextlib import asynccontextmanager
from sqlalchemy import text
from .database.core import engine
from .database.models import Base
from .routers import register_routers
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import logging
import os
from .database.s3.base import create_s3_buckets
from .seed_demo import seed_demo_data

logger = logging.getLogger(__name__)


def _run_schema_migrations():
    """Idempotent column additions and data repairs so existing PostgreSQL databases upgrade safely."""
    migrations = [
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS reactions JSONB DEFAULT '{}'::jsonb",
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN DEFAULT FALSE",
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMPTZ",
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS pinned_by BIGINT",
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS voice_duration INTEGER",
        "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS position INTEGER DEFAULT 0",
        "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS tags VARCHAR[] DEFAULT ARRAY[]::VARCHAR[]",
        "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS checklist JSONB DEFAULT '[]'::jsonb",
        # Heal legacy seeded relationships that used 'accepted' instead of RelationshipStatus.FRIEND ('friend')
        "UPDATE relationships SET status = 'friend' WHERE status = 'accepted'",
        # Heal any messages whose read_by became a JSONB array due to double-encoded JSON concatenation
        "UPDATE messages SET read_by = '{}'::jsonb WHERE read_by IS NOT NULL AND jsonb_typeof(read_by) <> 'object'",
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
    if os.getenv("SEED_DEMO_DATA", "false").lower() in ("1", "true", "yes"):
        try:
            seed_demo_data()
        except Exception as exc:
            logger.warning("Demo seed skipped: %s", exc)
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
