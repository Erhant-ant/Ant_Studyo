from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.migrations import default_settings_dict
from app.models.base import utc_now_iso
from app.models.setting import SettingRow
from app.schemas.settings import AppSettings, AppSettingsPatch


class SettingsRepository:
    def __init__(self, session: Session, default_dir: Path | None = None) -> None:
        self.session = session
        self.default_dir = default_dir

    def get_all(self) -> AppSettings:
        rows = self.session.scalars(select(SettingRow)).all()
        merged: dict[str, Any] = default_settings_dict(self.default_dir)
        for row in rows:
            try:
                merged[row.key] = json.loads(row.value_json)
            except json.JSONDecodeError:
                continue
        return AppSettings.model_validate(merged)

    def update(self, patch: AppSettingsPatch) -> AppSettings:
        current = self.get_all()
        updates = patch.model_dump(exclude_unset=True)
        merged = current.model_dump()
        merged.update(updates)
        validated = AppSettings.model_validate(merged)

        now = utc_now_iso()
        data = validated.model_dump()
        for key in updates:
            self._upsert(key, data[key], now)
        if "default_output_dir" in updates and "allowed_output_dirs" not in updates:
            # Ensure allowed_output_dirs persistence if modified externally
            self._upsert("allowed_output_dirs", data["allowed_output_dirs"], now)
        self.session.commit()
        return validated

    def set_many(self, values: dict[str, Any]) -> AppSettings:
        now = utc_now_iso()
        for key, value in values.items():
            self._upsert(key, value, now)
        self.session.commit()
        return self.get_all()

    def reset(self) -> AppSettings:
        defaults = default_settings_dict(self.default_dir)
        now = utc_now_iso()
        for key, value in defaults.items():
            self._upsert(key, value, now)
        self.session.commit()
        return self.get_all()

    def _upsert(self, key: str, value: Any, now: str) -> None:
        existing = self.session.get(SettingRow, key)
        serialized = json.dumps(value)
        if existing is None:
            self.session.add(SettingRow(key=key, value_json=serialized, updated_at=now))
        else:
            existing.value_json = serialized
            existing.updated_at = now
