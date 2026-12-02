from __future__ import annotations

import base64
import re
from dataclasses import dataclass
from pathlib import Path

from mutagen.flac import FLAC, Picture
from mutagen.id3 import APIC, ID3, TALB, TCON, TDRC, TIT2, TPE1, TPE2, TRCK, ID3NoHeaderError
from mutagen.mp4 import MP4, MP4Cover
from mutagen.oggopus import OggOpus
from mutagen.oggvorbis import OggVorbis
from mutagen.wave import WAVE

from app.core.config import Settings
from app.services.tools import require_ffmpeg, run_process

_NOISE_PATTERNS = [
    re.compile(
        r"\s*[\(\[]\s*official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer)\s*[\)\]]",
        re.I,
    ),
    re.compile(
        r"\s*[\(\[]\s*(?:lyrics?|audio|hd|4k|uhd|hq|remastered(?:\s+\d{4})?)\s*[\)\]]",
        re.I,
    ),
]


@dataclass
class Tags:
    title: str | None = None
    artist: str | None = None
    album: str | None = None
    album_artist: str | None = None
    track_number: int | None = None
    year: int | None = None
    genre: str | None = None


def parse_title(raw_title: str, uploader: str | None = None) -> tuple[str | None, str, bool]:
    """Attempt to split 'Artist - Title' cleanly; returns (artist, title, confident)."""
    cleaned = raw_title.strip()
    for pat in _NOISE_PATTERNS:
        cleaned = pat.sub("", cleaned).strip()
    cleaned = " ".join(cleaned.split()) or raw_title.strip()

    for sep in (" - ", " – ", " — "):
        if sep in cleaned:
            left, right = cleaned.split(sep, 1)
            left = left.strip()
            right = right.strip()
            if left and right:
                return left, right, True

    if uploader:
        clean_uploader = re.sub(r"\s*-\s*Topic$", "", uploader.strip(), flags=re.IGNORECASE).strip()
        if clean_uploader:
            return clean_uploader, cleaned, False

    return None, cleaned, False


def prepare_cover(
    image_path: Path,
    work_dir: Path,
    *,
    max_px: int = 500,
    square_crop: bool = True,
    settings: Settings | None = None,
) -> bytes:
    """Normalize cover art into a baseline JPEG sized up to max_px."""
    ffmpeg = require_ffmpeg(settings)
    out_jpg = work_dir / f"cover_{max_px}.jpg"

    if square_crop:
        vf = (
            f"crop='min(iw,ih)':'min(iw,ih)',"
            f"scale='min({max_px},iw)':'min({max_px},ih)':force_original_aspect_ratio=decrease"
        )
    else:
        vf = f"scale='min({max_px},iw)':'min({max_px},ih)':force_original_aspect_ratio=decrease"

    args = [
        str(ffmpeg),
        "-hide_banner",
        "-nostdin",
        "-loglevel",
        "error",
        "-i",
        str(image_path),
        "-vf",
        vf,
        "-frames:v",
        "1",
        "-c:v",
        "mjpeg",
        "-q:v",
        "3",
        "-y",
        str(out_jpg),
    ]
    res = run_process(args, timeout=20.0)
    if res.returncode != 0 or not out_jpg.is_file():
        raise ValueError(f"Could not process cover image: {res.stderr}")
    return out_jpg.read_bytes()


def write_tags(
    file_path: Path,
    fmt: str,
    tags: Tags,
    *,
    cover_jpeg: bytes | None = None,
    id3v1: bool = False,
    remove_cover: bool = False,
) -> list[dict[str, str]]:
    """Write audio metadata and optional album art using Mutagen."""
    fmt_lower = fmt.lower()
    warnings: list[dict[str, str]] = []

    if fmt_lower == "aac":
        warnings.append(
            {
                "code": "METADATA_UNSUPPORTED",
                "message": (
                    "Raw ADTS AAC container does not support embedded metadata tags; "
                    "use M4A for metadata."
                ),
            }
        )
        return warnings

    if fmt_lower == "mp3":
        try:
            audio = ID3(str(file_path))
        except ID3NoHeaderError:
            audio = ID3()
        _apply_id3_tags(audio, tags, cover_jpeg=cover_jpeg, remove_cover=remove_cover)
        audio.save(str(file_path), v2_version=3, v1=2 if id3v1 else 0)
        return warnings

    if fmt_lower == "wav":
        wav = WAVE(str(file_path))
        if wav.tags is None:
            wav.add_tags()
        assert wav.tags is not None
        _apply_id3_tags(wav.tags, tags, cover_jpeg=cover_jpeg, remove_cover=remove_cover)
        wav.save()
        return warnings

    if fmt_lower in ("m4a", "mp4"):
        mp4 = MP4(str(file_path))
        if mp4.tags is None:
            mp4.add_tags()
        assert mp4.tags is not None
        if tags.title:
            mp4.tags["\xa9nam"] = [tags.title]
        if tags.artist:
            mp4.tags["\xa9ART"] = [tags.artist]
        if tags.album:
            mp4.tags["\xa9alb"] = [tags.album]
        if tags.album_artist:
            mp4.tags["aART"] = [tags.album_artist]
        if tags.track_number is not None:
            mp4.tags["trkn"] = [(int(tags.track_number), 0)]
        if tags.year is not None:
            mp4.tags["\xa9day"] = [str(tags.year)]
        if tags.genre:
            mp4.tags["\xa9gen"] = [tags.genre]
        if remove_cover:
            mp4.tags.pop("covr", None)
        elif cover_jpeg:
            mp4.tags["covr"] = [MP4Cover(cover_jpeg, imageformat=MP4Cover.FORMAT_JPEG)]
        mp4.save()
        return warnings

    if fmt_lower == "flac":
        flac = FLAC(str(file_path))
        _apply_vorbis_tags(flac, tags)
        if remove_cover:
            flac.clear_pictures()
        elif cover_jpeg:
            flac.clear_pictures()
            flac.add_picture(_build_flac_picture(cover_jpeg))
        flac.save()
        return warnings

    if fmt_lower in ("ogg", "opus"):
        ogg = OggOpus(str(file_path)) if fmt_lower == "opus" else OggVorbis(str(file_path))
        _apply_vorbis_tags(ogg, tags)
        if remove_cover:
            ogg.pop("metadata_block_picture", None)
        elif cover_jpeg:
            pic = _build_flac_picture(cover_jpeg)
            encoded = base64.b64encode(pic.write()).decode("ascii")
            ogg["metadata_block_picture"] = [encoded]
        ogg.save()
        return warnings

    if fmt_lower in ("mkv", "webm"):
        return warnings

    warnings.append(
        {
            "code": "METADATA_UNSUPPORTED",
            "message": f"Metadata writing is not supported for format '{fmt_lower}'.",
        }
    )
    return warnings


def read_tags(file_path: Path, fmt: str | None = None) -> tuple[Tags, bool]:
    """Read metadata tags and cover presence from an audio file."""
    fmt_lower = (fmt or file_path.suffix.lstrip(".")).lower()

    if fmt_lower == "mp3":
        try:
            id3 = ID3(str(file_path))
        except ID3NoHeaderError:
            return Tags(), False
        return _read_id3_tags(id3)

    if fmt_lower == "wav":
        wav = WAVE(str(file_path))
        if wav.tags is None:
            return Tags(), False
        return _read_id3_tags(wav.tags)

    if fmt_lower in ("m4a", "mp4"):
        mp4 = MP4(str(file_path))
        t = mp4.tags or {}
        trkn = t.get("trkn")
        track_num = int(trkn[0][0]) if trkn and isinstance(trkn[0], tuple) else None
        year_raw = _first_str(t.get("\xa9day"))
        return (
            Tags(
                title=_first_str(t.get("\xa9nam")),
                artist=_first_str(t.get("\xa9ART")),
                album=_first_str(t.get("\xa9alb")),
                album_artist=_first_str(t.get("aART")),
                track_number=track_num,
                year=_parse_year(year_raw),
                genre=_first_str(t.get("\xa9gen")),
            ),
            bool(t.get("covr")),
        )

    if fmt_lower == "flac":
        flac = FLAC(str(file_path))
        return _read_vorbis_tags(flac), bool(flac.pictures)

    if fmt_lower in ("ogg", "opus"):
        ogg = OggOpus(str(file_path)) if fmt_lower == "opus" else OggVorbis(str(file_path))
        has_pic = bool(ogg.get("metadata_block_picture"))
        return _read_vorbis_tags(ogg), has_pic

    return Tags(), False


def read_cover(file_path: Path, fmt: str | None = None) -> tuple[bytes, str] | None:
    """Extract embedded cover art bytes and MIME type from an audio file if present."""
    fmt_lower = (fmt or file_path.suffix.lstrip(".")).lower()
    if fmt_lower == "mp3":
        try:
            id3 = ID3(str(file_path))
        except ID3NoHeaderError:
            return None
        pics = id3.getall("APIC")
        if pics:
            return bytes(pics[0].data), str(pics[0].mime or "image/jpeg")
        return None
    if fmt_lower == "wav":
        wav = WAVE(str(file_path))
        if wav.tags is None:
            return None
        pics = wav.tags.getall("APIC")
        if pics:
            return bytes(pics[0].data), str(pics[0].mime or "image/jpeg")
        return None
    if fmt_lower in ("m4a", "mp4"):
        mp4 = MP4(str(file_path))
        covr = (mp4.tags or {}).get("covr")
        if covr:
            first = covr[0]
            mime = (
                "image/png"
                if getattr(first, "imageformat", None) == MP4Cover.FORMAT_PNG
                else "image/jpeg"
            )
            return bytes(first), mime
        return None
    if fmt_lower == "flac":
        flac = FLAC(str(file_path))
        if flac.pictures:
            return bytes(flac.pictures[0].data), str(flac.pictures[0].mime or "image/jpeg")
        return None
    if fmt_lower in ("ogg", "opus"):
        ogg = OggOpus(str(file_path)) if fmt_lower == "opus" else OggVorbis(str(file_path))
        encoded_list = ogg.get("metadata_block_picture")
        if encoded_list:
            pic = Picture(base64.b64decode(encoded_list[0]))
            return bytes(pic.data), str(pic.mime or "image/jpeg")
        return None
    return None


def _apply_id3_tags(
    id3: ID3, tags: Tags, *, cover_jpeg: bytes | None, remove_cover: bool
) -> None:
    if tags.title is not None:
        id3.setall("TIT2", [TIT2(encoding=3, text=tags.title)])
    if tags.artist is not None:
        id3.setall("TPE1", [TPE1(encoding=3, text=tags.artist)])
    if tags.album is not None:
        id3.setall("TALB", [TALB(encoding=3, text=tags.album)])
    if tags.album_artist is not None:
        id3.setall("TPE2", [TPE2(encoding=3, text=tags.album_artist)])
    if tags.track_number is not None:
        id3.setall("TRCK", [TRCK(encoding=3, text=str(tags.track_number))])
    if tags.year is not None:
        id3.setall("TDRC", [TDRC(encoding=3, text=str(tags.year))])
    if tags.genre is not None:
        id3.setall("TCON", [TCON(encoding=3, text=tags.genre)])
    if remove_cover:
        id3.delall("APIC")
    elif cover_jpeg:
        id3.delall("APIC")
        id3.add(
            APIC(
                encoding=3,
                mime="image/jpeg",
                type=3,
                desc="Cover",
                data=cover_jpeg,
            )
        )


def _read_id3_tags(id3: ID3) -> tuple[Tags, bool]:
    def _txt(frame_id: str) -> str | None:
        frame = id3.get(frame_id)
        if frame and getattr(frame, "text", None):
            val = str(frame.text[0]).strip()
            return val or None
        return None

    trck = _txt("TRCK")
    track_num: int | None = None
    if trck:
        try:
            track_num = int(trck.split("/")[0])
        except ValueError:
            track_num = None

    return (
        Tags(
            title=_txt("TIT2"),
            artist=_txt("TPE1"),
            album=_txt("TALB"),
            album_artist=_txt("TPE2"),
            track_number=track_num,
            year=_parse_year(_txt("TDRC")),
            genre=_txt("TCON"),
        ),
        bool(id3.getall("APIC")),
    )


def _apply_vorbis_tags(audio: FLAC | OggVorbis | OggOpus, tags: Tags) -> None:
    if tags.title is not None:
        audio["title"] = [tags.title]
    if tags.artist is not None:
        audio["artist"] = [tags.artist]
    if tags.album is not None:
        audio["album"] = [tags.album]
    if tags.album_artist is not None:
        audio["albumartist"] = [tags.album_artist]
    if tags.track_number is not None:
        audio["tracknumber"] = [str(tags.track_number)]
    if tags.year is not None:
        audio["date"] = [str(tags.year)]
    if tags.genre is not None:
        audio["genre"] = [tags.genre]


def _read_vorbis_tags(audio: FLAC | OggVorbis | OggOpus) -> Tags:
    trck = _first_str(audio.get("tracknumber"))
    track_num: int | None = None
    if trck:
        try:
            track_num = int(trck.split("/")[0])
        except ValueError:
            track_num = None
    return Tags(
        title=_first_str(audio.get("title")),
        artist=_first_str(audio.get("artist")),
        album=_first_str(audio.get("album")),
        album_artist=_first_str(audio.get("albumartist")),
        track_number=track_num,
        year=_parse_year(_first_str(audio.get("date"))),
        genre=_first_str(audio.get("genre")),
    )


def _build_flac_picture(cover_jpeg: bytes) -> Picture:
    pic = Picture()
    pic.data = cover_jpeg
    pic.type = 3
    pic.mime = "image/jpeg"
    pic.desc = "Cover"
    return pic


def _first_str(values: object) -> str | None:
    if isinstance(values, list) and values:
        val = str(values[0]).strip()
        return val or None
    return None


def _parse_year(raw: str | None) -> int | None:
    if not raw:
        return None
    m = re.search(r"(\d{4})", raw)
    if not m:
        return None
    year = int(m.group(1))
    return year if 1900 <= year <= 2100 else None
