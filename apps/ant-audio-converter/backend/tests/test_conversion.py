from __future__ import annotations

import shutil
import threading
import time
from pathlib import Path
from types import SimpleNamespace

import pytest

from app.core.config import Settings
from app.core.errors import AppError, DependencyMissingError, DiskFullError, MediaCorruptError
from app.schemas.jobs import ConversionOptions
from app.services.converter import convert_audio, verify_output
from app.services.file_manager import check_free_space
from app.services.probe import probe_media
from tests.conftest import SyntheticMedia

pytestmark = pytest.mark.ffmpeg


@pytest.mark.parametrize("bitrate", [64, 96, 128, 192, 256, 320])
def test_mp3_cbr_bitrates_verified_by_ffprobe(
    synthetic_media: SyntheticMedia,
    test_settings: Settings,
    tmp_path: Path,
    bitrate: int,
) -> None:
    probe_in = probe_media(synthetic_media.sine_wav, settings=test_settings)
    out_file = tmp_path / f"out_{bitrate}.mp3"
    opts = ConversionOptions(format="mp3", bitrate_mode="cbr", bitrate_kbps=bitrate)

    eff_dur, copied = convert_audio(
        synthetic_media.sine_wav, out_file, opts, probe_in, settings=test_settings
    )
    assert copied is False
    verified = verify_output(
        out_file,
        opts,
        expected_duration_sec=eff_dur,
        was_stream_copied=copied,
        settings=test_settings,
    )
    assert verified.primary_audio is not None
    assert verified.primary_audio.codec_name == "mp3"
    assert verified.audio_bitrate_kbps is not None
    assert abs(verified.audio_bitrate_kbps - bitrate) <= max(12.0, bitrate * 0.10)


def test_mp3_vbr_and_all_supported_formats(
    synthetic_media: SyntheticMedia,
    test_settings: Settings,
    tmp_path: Path,
) -> None:
    probe_in = probe_media(synthetic_media.sine_wav, settings=test_settings)

    # MP3 VBR
    vbr_out = tmp_path / "out_vbr.mp3"
    vbr_opts = ConversionOptions(format="mp3", bitrate_mode="vbr", vbr_quality=2)
    dur, copied = convert_audio(
        synthetic_media.sine_wav, vbr_out, vbr_opts, probe_in, settings=test_settings
    )
    verify_output(
        vbr_out,
        vbr_opts,
        expected_duration_sec=dur,
        was_stream_copied=copied,
        settings=test_settings,
    )

    # All other formats
    format_cases = [
        ConversionOptions(format="wav", bitrate_mode="lossless"),
        ConversionOptions(format="flac", bitrate_mode="lossless"),
        ConversionOptions(format="m4a", bitrate_mode="cbr", bitrate_kbps=192),
        ConversionOptions(format="aac", bitrate_mode="cbr", bitrate_kbps=192),
        ConversionOptions(format="ogg", bitrate_mode="cbr", bitrate_kbps=160),
        ConversionOptions(format="opus", bitrate_mode="cbr", bitrate_kbps=160),
    ]
    for opts in format_cases:
        out_path = tmp_path / f"test.{opts.format}"
        d, cp = convert_audio(
            synthetic_media.sine_wav, out_path, opts, probe_in, settings=test_settings
        )
        verify_output(
            out_path,
            opts,
            expected_duration_sec=d,
            was_stream_copied=cp,
            settings=test_settings,
        )


def test_mono_sample_rate_normalize_trim_silence_and_video_to_mp3(
    synthetic_media: SyntheticMedia,
    test_settings: Settings,
    tmp_path: Path,
) -> None:
    probe_wav = probe_media(synthetic_media.sine_wav, settings=test_settings)

    # Mono + 44100 + normalize + trim (1s..3s -> ~2s)
    opts_dsp = ConversionOptions(
        format="mp3",
        bitrate_mode="cbr",
        bitrate_kbps=128,
        channels=1,
        sample_rate=44100,
        normalize=True,
        trim_start=1.0,
        trim_end=3.0,
    )
    dsp_out = tmp_path / "dsp.mp3"
    eff_dur, copied = convert_audio(
        synthetic_media.sine_wav, dsp_out, opts_dsp, probe_wav, settings=test_settings
    )
    v_dsp = verify_output(
        dsp_out,
        opts_dsp,
        expected_duration_sec=eff_dur,
        was_stream_copied=copied,
        settings=test_settings,
    )
    assert v_dsp.primary_audio is not None
    assert v_dsp.primary_audio.channels == 1
    assert v_dsp.primary_audio.sample_rate == 44100
    assert v_dsp.duration_sec is not None and 1.7 <= v_dsp.duration_sec <= 2.3

    # Silence removal shortens 7s padded audio down toward ~3s
    probe_sil = probe_media(synthetic_media.silence_padded_wav, settings=test_settings)
    opts_sil = ConversionOptions(
        format="mp3", bitrate_mode="cbr", bitrate_kbps=192, remove_silence=True
    )
    sil_out = tmp_path / "trimmed_silence.mp3"
    eff_sil, cp_sil = convert_audio(
        synthetic_media.silence_padded_wav, sil_out, opts_sil, probe_sil, settings=test_settings
    )
    v_sil = verify_output(
        sil_out,
        opts_sil,
        expected_duration_sec=eff_sil,
        was_stream_copied=cp_sil,
        settings=test_settings,
    )
    assert v_sil.duration_sec is not None and v_sil.duration_sec < 4.5

    # Video MP4 -> MP3
    probe_vid = probe_media(synthetic_media.video_mp4, settings=test_settings)
    assert probe_vid.has_video is True
    opts_vid = ConversionOptions(car_mode=True)
    vid_out = tmp_path / "video_audio.mp3"
    eff_v, cp_v = convert_audio(
        synthetic_media.video_mp4, vid_out, opts_vid, probe_vid, settings=test_settings
    )
    v_vid = verify_output(
        vid_out,
        opts_vid,
        expected_duration_sec=eff_v,
        was_stream_copied=cp_v,
        settings=test_settings,
    )
    assert v_vid.has_video is False


def test_corrupt_missing_ffmpeg_disk_full_and_cancel(
    synthetic_media: SyntheticMedia,
    test_settings: Settings,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Corrupt media
    with pytest.raises(MediaCorruptError) as exc_corrupt:
        probe_media(synthetic_media.corrupt_mp4, settings=test_settings)
    assert exc_corrupt.value.code == "MEDIA_CORRUPT"

    # Missing FFmpeg
    bad_cfg = Settings(
        project_root=tmp_path,
        storage_dir=tmp_path / "s2",
        ffmpeg_path=tmp_path / "missing_ffmpeg.exe",
        ffprobe_path=tmp_path / "missing_ffprobe.exe",
    )
    probe_wav = probe_media(synthetic_media.sine_wav, settings=test_settings)
    with pytest.raises(DependencyMissingError) as exc_dep:
        convert_audio(
            synthetic_media.sine_wav,
            tmp_path / "x.mp3",
            ConversionOptions(),
            probe_wav,
            settings=bad_cfg,
        )
    assert exc_dep.value.code == "FFMPEG_NOT_FOUND"

    # Disk full simulation
    monkeypatch.setattr(
        shutil,
        "disk_usage",
        lambda _path: SimpleNamespace(total=100_000_000, used=99_900_000, free=100_000),
    )
    with pytest.raises(DiskFullError) as exc_disk:
        check_free_space(tmp_path, 10_000_000)
    assert exc_disk.value.code == "DISK_FULL"

    # Cancel mid-conversion
    probe_long = probe_media(synthetic_media.long_wav, settings=test_settings)
    cancel_ev = threading.Event()
    out_cancel = tmp_path / "cancelled.mp3"

    def _trigger_cancel() -> None:
        time.sleep(0.2)
        cancel_ev.set()

    t = threading.Thread(target=_trigger_cancel, daemon=True)
    t.start()
    with pytest.raises(AppError) as exc_cancel:
        convert_audio(
            synthetic_media.long_wav,
            out_cancel,
            ConversionOptions(format="mp3", bitrate_mode="cbr", bitrate_kbps=320),
            probe_long,
            cancel_event=cancel_ev,
            settings=test_settings,
        )
    t.join(timeout=2)
    assert exc_cancel.value.code == "JOB_CANCELLED"
