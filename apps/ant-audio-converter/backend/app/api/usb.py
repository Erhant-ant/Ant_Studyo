from __future__ import annotations

import asyncio

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import NotFoundError
from app.core.security import require_session
from app.repositories.media_repo import MediaRepository
from app.repositories.usb_repo import UsbRepository
from app.schemas.common import Page
from app.schemas.usb import (
    UsbDriveOut,
    UsbTransferHistoryOut,
    UsbTransferRequest,
    UsbTransferResponse,
)
from app.services.events import EventBus
from app.services.usb_manager import UsbDriveInfo, detect_removable_drives, execute_usb_transfer

router = APIRouter(prefix="/usb", tags=["usb"], dependencies=[Depends(require_session)])


def _get_drives(request: Request) -> list[UsbDriveInfo]:
    provider = getattr(request.app.state, "usb_drive_provider", detect_removable_drives)
    return list(provider())


@router.get("/drives", response_model=list[UsbDriveOut])
def list_usb_drives(request: Request) -> list[UsbDriveOut]:
    drives = _get_drives(request)
    return [
        UsbDriveOut(
            drive_letter=d.drive_letter,
            label=d.label,
            total_bytes=d.total_bytes,
            used_bytes=d.used_bytes,
            free_bytes=d.free_bytes,
            filesystem=d.filesystem,
            accessible=d.accessible,
            is_fat32=d.is_fat32,
        )
        for d in drives
    ]


@router.post("/transfer", response_model=UsbTransferResponse)
async def transfer_to_usb(
    payload: UsbTransferRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> UsbTransferResponse:
    media_items = MediaRepository(db).get_many(payload.media_ids)
    if not media_items:
        raise NotFoundError(code="MEDIA_NOT_FOUND", message="No matching media items found.")

    drives = _get_drives(request)
    event_bus: EventBus = request.app.state.events

    response, history_rows = await asyncio.to_thread(
        execute_usb_transfer,
        payload,
        media_items,
        drives,
        event_bus=event_bus,
    )
    UsbRepository(db).add_many(history_rows)
    return response


@router.get("/transfers", response_model=Page[UsbTransferHistoryOut])
def list_usb_transfers(
    drive_letter: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> Page[UsbTransferHistoryOut]:
    rows, total = UsbRepository(db).list_transfers(
        drive_letter=drive_letter, page=page, page_size=page_size
    )
    return Page(
        items=[
            UsbTransferHistoryOut(
                id=r.id,
                transfer_id=r.transfer_id,
                media_item_id=r.media_item_id,
                drive_letter=r.drive_letter,
                drive_label=r.drive_label,
                target_path=r.target_path,
                file_size_bytes=r.file_size_bytes,
                checksum=r.checksum,
                verified=bool(r.verified),
                status=r.status,
                error_message=r.error_message,
                created_at=r.created_at,
            )
            for r in rows
        ],
        total=total,
        page=page,
        page_size=page_size,
    )
