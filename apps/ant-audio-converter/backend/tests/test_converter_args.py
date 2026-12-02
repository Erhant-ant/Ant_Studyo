from __future__ import annotations

from pathlib import Path

from app.schemas.jobs import ConversionOptions
from app.services.converter import build_ffmpeg_args
from app.services.probe import AudioStreamInfo, ProbeResult


def _dummy_probe(codec: str = "pcm_s16le", sr: int = 44100, ch: int = 2) -> ProbeResult:
    return ProbeResult(
        file_path="in.wav",
        format_name="wav",
        duration_sec=10.0,
        size_bytes=1000,
        bit_rate_bps=1411000,
        has_video=False,
        audio_streams=[
            AudioStreamInfo(
                index=0,
                codec_name=codec,
                bit_rate_bps=1411000,
                sample_rate=sr,
                channels=ch,
                channel_layout="stereo",
            )
        ],
    )


def test_build_args_all_profiles_and_metachar_safety(tmp_path: Path) -> None:
    ffmpeg = Path("ffmpeg.exe")
    tricky_in = tmp_path / "a&b;$(calc)|x.mp4"
    out = tmp_path / "out.mp3"

    # Metacharacter filename must remain a single argv element
    opts_mp3 = ConversionOptions(format="mp3", bitrate_mode="cbr", bitrate_kbps=192)
    args = build_ffmpeg_args(ffmpeg, tricky_in, out, opts_mp3, _dummy_probe())
    assert str(tricky_in) in args
    assert args[args.index("-i") + 1] == str(tricky_in)
    assert "libmp3lame" in args and "192k" in args

    # Loudnorm always forces -ar explicitly
    opts_norm = ConversionOptions(
        format="mp3", bitrate_mode="cbr", bitrate_kbps=192, normalize=True
    )
    args_norm = build_ffmpeg_args(ffmpeg, tricky_in, out, opts_norm, _dummy_probe(sr=96000))
    assert "-af" in args_norm
    assert "-ar" in args_norm
    assert args_norm[args_norm.index("-ar") + 1] == "48000"

    # Opus forces 48000 Hz
    opts_opus = ConversionOptions(format="opus", bitrate_mode="cbr", bitrate_kbps=160)
    args_opus = build_ffmpeg_args(ffmpeg, tricky_in, tmp_path / "o.opus", opts_opus, _dummy_probe())
    assert args_opus[args_opus.index("-ar") + 1] == "48000"
    assert "libopus" in args_opus

    # Car Audio mode
    opts_car = ConversionOptions(car_mode=True)
    args_car = build_ffmpeg_args(ffmpeg, tricky_in, out, opts_car, _dummy_probe())
    assert args_car[args_car.index("-ar") + 1] == "44100"
    assert args_car[args_car.index("-ac") + 1] == "2"


def test_no_shell_true_in_backend_app() -> None:
    app_dir = Path(__file__).resolve().parents[1] / "app"
    for py_file in app_dir.rglob("*.py"):
        content = py_file.read_text(encoding="utf-8")
        assert "shell=True" not in content, f"shell=True found in {py_file}"
