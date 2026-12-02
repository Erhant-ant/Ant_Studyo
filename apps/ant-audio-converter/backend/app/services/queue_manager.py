from __future__ import annotations

import asyncio
import contextlib
import threading

import psutil
from sqlalchemy import select, update

from app.core.config import Settings
from app.core.database import DatabaseManager
from app.core.paths import StoragePaths
from app.models.base import utc_now_iso
from app.models.job import Job
from app.repositories.job_repo import JobRepository
from app.repositories.settings_repo import SettingsRepository
from app.services import pipeline
from app.services.events import EventBus


class QueueManager:
    """AsyncIO job dispatcher running conversion pipelines in bounded worker threads."""

    def __init__(
        self,
        db_mgr: DatabaseManager,
        storage: StoragePaths,
        settings: Settings,
        event_bus: EventBus,
    ) -> None:
        self.db_mgr = db_mgr
        self.storage = storage
        self.settings = settings
        self.event_bus = event_bus

        self._wake_event = asyncio.Event()
        self._stop_event = asyncio.Event()
        self._dispatcher_task: asyncio.Task[None] | None = None
        self._active_tasks: dict[str, asyncio.Task[None]] = {}
        self._cancel_events: dict[str, threading.Event] = {}

    async def startup(self) -> None:
        loop = asyncio.get_running_loop()
        self.event_bus.set_loop(loop)

        with self.db_mgr.session_factory() as db:
            JobRepository(db).mark_active_interrupted()

        self._stop_event.clear()
        self._dispatcher_task = asyncio.create_task(
            self._dispatcher_loop(), name="aac-queue-dispatcher"
        )
        self._wake_event.set()

    async def shutdown(self) -> None:
        self._stop_event.set()
        for ev in self._cancel_events.values():
            ev.set()
        self._wake_event.set()

        if self._dispatcher_task is not None:
            self._dispatcher_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._dispatcher_task

        if self._active_tasks:
            tasks = list(self._active_tasks.values())
            for t in tasks:
                t.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
        self._active_tasks.clear()
        self._cancel_events.clear()

    def notify(self) -> None:
        self._wake_event.set()

    def has_active_jobs(self) -> bool:
        """Return True if any worker task or non-terminal DB job is currently active."""
        if any(not task.done() for task in self._active_tasks.values()):
            return True
        active_statuses = (
            "pending",
            "analyzing",
            "downloading",
            "converting",
            "writing_metadata",
            "verifying",
        )
        with self.db_mgr.session_factory() as db:
            row = db.scalar(select(Job.id).where(Job.status.in_(active_statuses)).limit(1))
            return row is not None

    def cancel_job(self, job_id: str) -> str:
        """Cancel a pending or active job. Returns updated status."""
        cancel_ev = self._cancel_events.get(job_id)
        if cancel_ev is not None:
            cancel_ev.set()

        now = utc_now_iso()
        with self.db_mgr.session_factory() as db:
            claim = db.execute(
                update(Job)
                .where(Job.id == job_id, Job.status == "pending")
                .values(
                    status="cancelled",
                    stage="cancelled",
                    error_code="JOB_CANCELLED",
                    error_message="Job was cancelled before starting.",
                    finished_at=now,
                    updated_at=now,
                )
            )
            db.commit()
            if int(claim.rowcount or 0) == 1:
                self.event_bus.publish_threadsafe(
                    {
                        "type": "job_update",
                        "job": {"id": job_id, "status": "cancelled", "stage": "cancelled"},
                    }
                )
                return "cancelled"
            job = db.get(Job, job_id)
            if job is None:
                return "not_found"
            return job.status

    def _resources_overloaded(self) -> bool:
        try:
            mem_pct = psutil.virtual_memory().percent
            cpu_pct = psutil.cpu_percent(interval=None)
            return mem_pct > 90.0 or cpu_pct > 95.0
        except Exception:
            return False

    async def _dispatcher_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                await self._dispatch_pending()
                try:
                    await asyncio.wait_for(self._wake_event.wait(), timeout=1.0)
                except TimeoutError:
                    pass
                self._wake_event.clear()
            except asyncio.CancelledError:
                raise
            except Exception:
                await asyncio.sleep(0.5)

    async def _dispatch_pending(self) -> None:
        # Clean finished task handles
        for jid, task in list(self._active_tasks.items()):
            if task.done():
                self._active_tasks.pop(jid, None)
                self._cancel_events.pop(jid, None)

        with self.db_mgr.session_factory() as db:
            app_settings = SettingsRepository(
                db, default_dir=self.settings.effective_default_output_dir
            ).get_all()
            concurrency = max(1, min(4, app_settings.concurrency))
            slots = concurrency - len(self._active_tasks)
            if slots <= 0:
                return
            pending = JobRepository(db).list_pending(limit=slots)

        if not pending:
            return

        if self._active_tasks and self._resources_overloaded():
            await asyncio.sleep(0.5)
            return

        for job in pending:
            if job.id in self._active_tasks:
                continue
            cancel_ev = threading.Event()
            self._cancel_events[job.id] = cancel_ev
            task = asyncio.create_task(
                self._run_worker(job.id, cancel_ev),
                name=f"aac-job-{job.id}",
            )
            self._active_tasks[job.id] = task

    async def _run_worker(self, job_id: str, cancel_ev: threading.Event) -> None:
        try:
            await asyncio.to_thread(
                pipeline.run_job,
                job_id,
                session_factory=self.db_mgr.session_factory,
                storage=self.storage,
                settings=self.settings,
                event_bus=self.event_bus,
                cancel_event=cancel_ev,
            )
        finally:
            self._active_tasks.pop(job_id, None)
            self._cancel_events.pop(job_id, None)
            self._wake_event.set()
