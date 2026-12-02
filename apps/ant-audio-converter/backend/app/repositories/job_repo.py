from __future__ import annotations

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.models.base import utc_now_iso
from app.models.job import Job

ACTIVE_JOB_STATUSES = ("analyzing", "downloading", "converting", "writing_metadata", "verifying")
TERMINAL_JOB_STATUSES = ("completed", "failed", "cancelled", "interrupted")


class JobRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def create(self, job: Job) -> Job:
        self.session.add(job)
        self.session.commit()
        self.session.refresh(job)
        return job

    def create_many(self, jobs: list[Job]) -> list[Job]:
        if not jobs:
            return []
        self.session.add_all(jobs)
        self.session.commit()
        for job in jobs:
            self.session.refresh(job)
        return jobs

    def get(self, job_id: str) -> Job | None:
        return self.session.get(Job, job_id)

    def next_position(self) -> int:
        max_pos = self.session.scalar(select(func.max(Job.position)))
        return int(max_pos or 0) + 1

    def list_jobs(
        self,
        *,
        status: str | None = None,
        page: int = 1,
        page_size: int = 50,
    ) -> tuple[list[Job], int]:
        stmt = select(Job)
        count_stmt = select(func.count(Job.id))
        if status:
            stmt = stmt.where(Job.status == status)
            count_stmt = count_stmt.where(Job.status == status)

        total = int(self.session.scalar(count_stmt) or 0)
        offset = max(0, (page - 1) * page_size)
        stmt = (
            stmt.order_by(Job.created_at.desc(), Job.position.asc())
            .offset(offset)
            .limit(page_size)
        )
        items = list(self.session.scalars(stmt).all())
        return items, total

    def list_pending(self, limit: int = 20) -> list[Job]:
        stmt = (
            select(Job)
            .where(Job.status == "pending")
            .order_by(Job.position.asc(), Job.created_at.asc())
            .limit(limit)
        )
        return list(self.session.scalars(stmt).all())

    def mark_active_interrupted(self) -> int:
        now = utc_now_iso()
        stmt = (
            update(Job)
            .where(Job.status.in_(ACTIVE_JOB_STATUSES))
            .values(
                status="interrupted",
                stage="interrupted",
                error_code="APP_RESTARTED",
                error_message="Application was restarted while job was running.",
                finished_at=now,
                updated_at=now,
            )
        )
        result = self.session.execute(stmt)
        self.session.commit()
        return int(result.rowcount or 0)

    def count_by_statuses(self, statuses: tuple[str, ...]) -> int:
        stmt = select(func.count(Job.id)).where(Job.status.in_(statuses))
        return int(self.session.scalar(stmt) or 0)

    def retry_job(self, job_id: str) -> Job | None:
        job = self.get(job_id)
        if job is None:
            return None
        if job.status not in ("failed", "cancelled", "interrupted"):
            return job
        now = utc_now_iso()
        job.status = "pending"
        job.stage = "pending"
        job.progress = 0.0
        job.downloaded_bytes = 0
        job.total_bytes = None
        job.speed_bps = None
        job.eta_sec = None
        job.error_code = None
        job.error_message = None
        job.finished_at = None
        job.position = self.next_position()
        job.updated_at = now
        self.session.commit()
        self.session.refresh(job)
        return job

    def reorder_pending(self, ordered_ids: list[str]) -> list[Job]:
        pending_jobs = list(
            self.session.scalars(
                select(Job)
                .where(Job.status == "pending")
                .order_by(Job.position.asc(), Job.created_at.asc())
            ).all()
        )
        by_id = {j.id: j for j in pending_jobs}
        new_order: list[Job] = []
        seen: set[str] = set()
        for jid in ordered_ids:
            if jid in by_id and jid not in seen:
                new_order.append(by_id[jid])
                seen.add(jid)
        for j in pending_jobs:
            if j.id not in seen:
                new_order.append(j)
                seen.add(j.id)

        now = utc_now_iso()
        for idx, job in enumerate(new_order, start=1):
            job.position = idx
            job.updated_at = now
        self.session.commit()
        return new_order

    def clear_finished(self) -> int:
        stmt = delete(Job).where(Job.status.in_(TERMINAL_JOB_STATUSES))
        res = self.session.execute(stmt)
        self.session.commit()
        return int(res.rowcount or 0)
