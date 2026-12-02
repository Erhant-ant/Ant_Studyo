from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.paths import get_storage_paths
from app.core.security import require_session
from app.repositories.profile_repo import ProfileRepository
from app.repositories.settings_repo import SettingsRepository
from app.schemas.profiles import ConversionProfileOut

router = APIRouter(prefix="/profiles", tags=["profiles"], dependencies=[Depends(require_session)])


@router.get("", response_model=list[ConversionProfileOut])
def list_profiles(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> list[ConversionProfileOut]:
    # Ensure default dir context is consistent
    _ = SettingsRepository(
        db, default_dir=get_storage_paths(settings.resolved_storage_dir).downloads
    )
    profiles = ProfileRepository(db).list_all()
    return [
        ConversionProfileOut(
            id=p.id,
            name=p.name,
            description=p.description,
            format=p.format,
            bitrate_mode=p.bitrate_mode,
            bitrate_kbps=p.bitrate_kbps,
            vbr_quality=p.vbr_quality,
            sample_rate=p.sample_rate,
            channels=p.channels,
            normalize=bool(p.normalize),
            car_mode=bool(p.car_mode),
            id3v1=bool(p.id3v1),
            embed_cover=bool(p.embed_cover),
            ascii_filenames=bool(p.ascii_filenames),
            is_builtin=bool(p.is_builtin),
        )
        for p in profiles
    ]
