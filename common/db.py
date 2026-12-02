"""SQLAlchemy setup. Only imported by services that own a database (database-per-service)."""
import logging
import os
import time

from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import DeclarativeBase, sessionmaker

engine = create_engine(os.environ["DATABASE_URL"], pool_pre_ping=True)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    with SessionLocal() as session:
        yield session


def init_db(retries: int = 30) -> None:
    """Create tables, waiting for Postgres to accept connections."""
    for attempt in range(retries):
        try:
            Base.metadata.create_all(engine)
            return
        except OperationalError:
            logging.warning("Database not ready (attempt %d), retrying...", attempt + 1)
            time.sleep(2)
    raise RuntimeError("Database never became ready")
