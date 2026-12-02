from __future__ import annotations

import shutil
from pathlib import Path

import pytest
from mutagen.id3 import ID3

from app.core.config import Settings
from app.services.metadata import Tags, parse_title, prepare_cover, read_tags, write_tags
from tests.conftest import SyntheticMedia


def test_parse_title_cases() -> None:
    artist, title, conf = parse_title("Sezen Aksu - Gülümse (Official Video)")
    assert artist == "Sezen Aksu"
    assert title == "Gülümse"
    assert conf is True

    artist2, title2, conf2 = parse_title("Bir Şarkı [Lyrics]", uploader="Sanatçı - Topic")
    assert artist2 == "Sanatçı"
    assert title2 == "Bir Şarkı"
    assert conf2 is False


@pytest.mark.ffmpeg
def test_id3_v23_v1_unicode_and_cover_roundtrip(
    synthetic_media: SyntheticMedia,
    test_settings: Settings,
    tmp_path: Path,
) -> None:
    target_mp3 = tmp_path / "tagged.mp3"
    shutil.copyfile(synthetic_media.sine_mp3, target_mp3)

    cover_bytes = prepare_cover(
        synthetic_media.cover_png, tmp_path, max_px=500, square_crop=True, settings=test_settings
    )
    tags = Tags(
        title="Çîroka Gelê (İstanbul Türküsü)",
        artist="Şêx Ûmer",
        album="Dengbêj Arşivi",
        album_artist="Ant Studyo",
        track_number=3,
        year=2025,
        genre="Folk",
    )
    warnings = write_tags(target_mp3, "mp3", tags, cover_jpeg=cover_bytes, id3v1=True)
    assert warnings == []

    id3 = ID3(str(target_mp3))
    assert id3.version == (2, 3, 0)

    loaded, has_cover = read_tags(target_mp3, "mp3")
    assert loaded.title == tags.title
    assert loaded.artist == tags.artist
    assert loaded.album == tags.album
    assert loaded.track_number == 3
    assert loaded.year == 2025
    assert has_cover is True

    # Remove cover
    write_tags(target_mp3, "mp3", tags, remove_cover=True)
    _, has_cover_after = read_tags(target_mp3, "mp3")
    assert has_cover_after is False
