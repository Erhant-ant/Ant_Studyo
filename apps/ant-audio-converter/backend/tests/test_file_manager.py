from __future__ import annotations

from pathlib import Path

from app.services.file_manager import (
    build_destination_path,
    render_template,
    resolve_collision,
    sanitize_component,
)


def test_sanitize_reserved_names_chars_and_unicode() -> None:
    assert sanitize_component("CON") == "_CON"
    assert sanitize_component("nul.mp3", preserve_extension=True) == "_nul.mp3"
    assert sanitize_component("COM¹") == "_COM¹"
    assert sanitize_component('a<b>c:d"e/f\\g|h?i*j...') == "a b c d e f g h i j"
    assert sanitize_component("   ...   ") == "Untitled"

    # Turkish & Kurdish characters preserved in normal mode
    kurdish_tr = "Şêx Ûmer - Çîroka Gelê (İstanbul)"
    assert sanitize_component(kurdish_tr, ascii_mode=False) == kurdish_tr

    # Transliterated in ASCII mode
    assert sanitize_component(kurdish_tr, ascii_mode=True) == "Sex Umer - Ciroka Gele (Istanbul)"


def test_long_filename_and_path_truncation(tmp_path: Path) -> None:
    long_title = "Şarkı_" * 60
    comp = sanitize_component(long_title)
    assert len(comp.encode("utf-16-le")) // 2 <= 150

    full = build_destination_path(tmp_path, [comp], "mp3")
    assert len(str(full)) <= 250


def test_collision_resolution_and_template_safety(tmp_path: Path) -> None:
    # Template cannot traverse out of output_dir
    parts = render_template("artist_album_title", title="../evil", artist="../../a", album="..")
    dest = build_destination_path(tmp_path, parts, "mp3")
    assert dest.resolve().is_relative_to(tmp_path.resolve())

    f1 = tmp_path / "Song.mp3"
    f1.write_bytes(b"1")
    p2, skip2 = resolve_collision(f1, "rename")
    assert skip2 is False
    assert p2.name == "Song (2).mp3"

    p_skip, skip_flag = resolve_collision(f1, "skip")
    assert skip_flag is True
    assert p_skip == f1
