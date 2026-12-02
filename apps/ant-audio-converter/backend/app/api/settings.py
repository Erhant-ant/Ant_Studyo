from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.core.paths import validate_output_directory
from app.core.security import require_session
from app.repositories.settings_repo import SettingsRepository
from app.schemas.settings import AppSettings, AppSettingsPatch

router = APIRouter(prefix="/settings", tags=["settings"], dependencies=[Depends(require_session)])


@router.get("", response_model=AppSettings)
def get_app_settings(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AppSettings:
    repo = SettingsRepository(db, default_dir=settings.effective_default_output_dir)
    return repo.get_all()


@router.patch("", response_model=AppSettings)
def patch_app_settings(
    payload: AppSettingsPatch,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AppSettings:
    repo = SettingsRepository(db, default_dir=settings.effective_default_output_dir)
    current = repo.get_all()

    validated_allowed: list[str] | None = None
    if payload.allowed_output_dirs is not None:
        validated_allowed = []
        for raw_dir in payload.allowed_output_dirs:
            resolved = validate_output_directory(raw_dir, settings.project_root)
            s = str(resolved)
            if s not in validated_allowed:
                validated_allowed.append(s)

    resolved_default_dir: str | None = None
    if payload.default_output_dir is not None:
        resolved = validate_output_directory(payload.default_output_dir, settings.project_root)
        resolved_default_dir = str(resolved)
        base_allowed = (
            validated_allowed
            if validated_allowed is not None
            else list(current.allowed_output_dirs)
        )
        if resolved_default_dir not in base_allowed:
            base_allowed.append(resolved_default_dir)
        validated_allowed = base_allowed

    patch_data = payload.model_dump(exclude_unset=True)
    if resolved_default_dir is not None:
        patch_data["default_output_dir"] = resolved_default_dir
    if validated_allowed is not None:
        patch_data["allowed_output_dirs"] = validated_allowed

    return repo.update(AppSettingsPatch.model_validate(patch_data))


@router.post("/reset", response_model=AppSettings)
def reset_app_settings(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AppSettings:
    repo = SettingsRepository(db, default_dir=settings.effective_default_output_dir)
    return repo.reset()
