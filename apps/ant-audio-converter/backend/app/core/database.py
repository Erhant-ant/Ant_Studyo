from __future__ import annotations

import sqlite3
from collections.abc import Iterator
from pathlib import Path

from fastapi import Request
from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import Session, sessionmaker


def _configure_sqlite_connection(
    dbapi_connection: sqlite3.Connection, _connection_record: object
) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys = ON;")
    cursor.execute("PRAGMA journal_mode = WAL;")
    cursor.execute("PRAGMA busy_timeout = 5000;")
    cursor.execute("PRAGMA synchronous = NORMAL;")
    cursor.close()


class DatabaseManager:
    """Manages SQLAlchemy engine and session lifecycle for a SQLite database file."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path.resolve()
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.engine: Engine = self._build_engine()
        self.session_factory = sessionmaker(
            bind=self.engine,
            autocommit=False,
            autoflush=False,
            expire_on_commit=False,
            class_=Session,
        )

    def _build_engine(self) -> Engine:
        url = f"sqlite:///{self.db_path.as_posix()}"
        engine = create_engine(
            url,
            connect_args={"check_same_thread": False, "timeout": 30},
            pool_pre_ping=True,
        )
        event.listen(engine, "connect", _configure_sqlite_connection)
        return engine

    def reload_engine(self) -> None:
        """Dispose existing connections and rebuild engine (used after DB restore)."""
        self.engine.dispose()
        self.engine = self._build_engine()
        self.session_factory.configure(bind=self.engine)

    def dispose(self) -> None:
        self.engine.dispose()


def get_db(request: Request) -> Iterator[Session]:
    """FastAPI dependency yielding a scoped SQLAlchemy Session."""
    db_manager: DatabaseManager = request.app.state.db
    session = db_manager.session_factory()
    try:
        yield session
    finally:
        session.close()
