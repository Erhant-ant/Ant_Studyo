from __future__ import annotations

import re
import threading
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from app.core.config import Settings
from app.core.errors import AppError
from app.schemas.jobs import ConversionOptions
from app.services.probe import ProbeResult, probe_media
from app.services.tools import require_ffmpeg, run_process


@dataclass(frozen=True)
class FormatSpec:
    ext: str
    codec: str
    expected_ffprobe_codec: str
    muxer: str | None = None
    extra_mux_flags: tuple[str, ...] = ()


FORMAT_SPECS: dict[str, FormatSpec] = {
    "mp3": FormatSpec(ext="mp3", codec="libmp3lame", expected_ffprobe_codec="mp3"),
    "wav": FormatSpec(ext="wav", codec="pcm_s16le", expected_ffprobe_codec="pcm_s16le"),
    "flac": FormatSpec(ext="flac", codec="flac", expected_ffprobe_codec="flac"),
    "m4a": FormatSpec(
        ext="m4a",
        codec="aac",
        expected_ffprobe_codec="aac",
        muxer="mp4",
        extra_mux_flags=("-movflags", "+faststart"),
    ),
    "aac": FormatSpec(
        ext="aac",
        codec="aac",
        expected_ffprobe_codec="aac",
        muxer="adts",
    ),
    "ogg": FormatSpec(ext="ogg", codec="libvorbis", expected_ffprobe_codec="vorbis"),
    "opus": FormatSpec(
        ext="opus",
        codec="libopus",
        expected_ffprobe_codec="opus",
        muxer="opus",
    ),
}

_VBR_APPROX_KBPS = {0: 245, 2: 190, 4: 165}
_SILENCE_START_RE = re.compile(r"silence_start:\s*([0-9.]+)")
_SILENCE_END_RE = re.compile(r"silence_end:\s*([0-9.]+)")


def can_stream_copy(probe: ProbeResult, opts: ConversionOptions) -> bool:
    """Return True when input audio already matches target codec/params with no DSP needed."""
    audio = probe.primary_audio
    if audio is None:
        return False
    if opts.car_mode or opts.normalize or opts.remove_silence:
        return False
    if opts.trim_start is not None or opts.trim_end is not None:
        return False
    if opts.channels is not None and audio.channels != opts.channels:
        return False
    if opts.sample_rate is not None and audio.sample_rate != opts.sample_rate:
        return False

    spec = FORMAT_SPECS[opts.format]
    if audio.codec_name != spec.expected_ffprobe_codec:
        return False

    if opts.format in ("wav", "flac"):
        return True

    # For lossy formats, copy only if source bitrate is not significantly above target
    source_kbps = probe.audio_bitrate_kbps
    if opts.bitrate_mode == "cbr" and opts.bitrate_kbps and source_kbps:
        return abs(source_kbps - opts.bitrate_kbps) <= max(16, int(opts.bitrate_kbps * 0.15))
    return False


def estimate_size(
    duration_sec: float,
    opts: ConversionOptions,
) -> tuple[int, bool]:
    """Estimate output file size in bytes and return (bytes, is_approximate)."""
    dur = max(0.0, duration_sec)
    if opts.trim_start is not None or opts.trim_end is not None:
        start = opts.trim_start or 0.0
        end = opts.trim_end if opts.trim_end is not None else dur
        dur = max(0.0, end - start)

    if opts.format == "wav":
        sr = opts.sample_rate or 44100
        ch = opts.channels or 2
        return int(dur * sr * ch * 2), False

    if opts.format == "flac":
        sr = opts.sample_rate or 44100
        ch = opts.channels or 2
        wav_bytes = dur * sr * ch * 2
        return int(wav_bytes * 0.6), True

    if opts.bitrate_mode == "vbr" and opts.format == "mp3":
        q = 2 if opts.vbr_quality is None else opts.vbr_quality
        kbps = _VBR_APPROX_KBPS.get(q, 190)
        return int((kbps * 1000 / 8) * dur), True

    kbps = opts.bitrate_kbps or 192
    is_approx = opts.bitrate_mode == "vbr"
    return int((kbps * 1000 / 8) * dur), is_approx


def quality_warnings(
    source_kbps: int | None,
    opts: ConversionOptions,
) -> list[dict[str, str]]:
    """Warn user when transcoding a lossy source to a higher bitrate."""
    warnings: list[dict[str, str]] = []
    if source_kbps is None:
        return warnings
    if opts.bitrate_mode == "cbr" and opts.bitrate_kbps and opts.bitrate_kbps > source_kbps + 32:
        warnings.append(
            {
                "code": "UPSCALE_NO_GAIN",
                "message": (
                    f"Source audio bitrate (~{source_kbps} kbps) is lower than target "
                    f"{opts.bitrate_kbps} kbps. Encoding at a higher bitrate will not restore "
                    "lost audio detail and only increases file size."
                ),
            }
        )
    return warnings


def detect_silence_bounds(
    input_path: Path,
    duration_sec: float | None,
    *,
    cancel_event: threading.Event | None = None,
    settings: Settings | None = None,
) -> tuple[float | None, float | None]:
    """Run streaming silencedetect pass to find leading/trailing silence trim points."""
    ffmpeg = require_ffmpeg(settings)
    args = [
        str(ffmpeg),
        "-hide_banner",
        "-nostdin",
        "-i",
        str(input_path),
        "-vn",
        "-sn",
        "-dn",
        "-af",
        "silencedetect=noise=-50dB:d=0.5",
        "-f",
        "null",
        "-",
    ]
    res = run_process(args, timeout=120.0, cancel_event=cancel_event)
    if res.cancelled or res.returncode != 0:
        return None, None

    starts: list[float] = []
    ends: list[float] = []
    for line in res.stderr.splitlines():
        ms = _SILENCE_START_RE.search(line)
        if ms:
            starts.append(float(ms.group(1)))
        me = _SILENCE_END_RE.search(line)
        if me:
            ends.append(float(me.group(1)))

    trim_start: float | None = None
    trim_end: float | None = None

    # Leading silence begins near t=0 and ends before track end
    if starts and ends and starts[0] <= 0.25:
        first_end = ends[0]
        if duration_sec is None or first_end < duration_sec - 0.5:
            trim_start = round(first_end, 3)

    # Trailing silence starts near end and continues to EOF (no end, or end right at EOF)
    if duration_sec and starts:
        last_start = starts[-1]
        ends_after = [e for e in ends if e > last_start]
        ends_at_eof = bool(ends_after) and abs(ends_after[-1] - duration_sec) <= 0.15
        if (not ends_after or ends_at_eof) and last_start > (trim_start or 0.0) + 0.5:
            trim_end = round(last_start, 3)

    return trim_start, trim_end


def build_ffmpeg_args(
    ffmpeg_bin: Path,
    input_path: Path,
    output_path: Path,
    opts: ConversionOptions,
    probe: ProbeResult,
    *,
    trim_bounds: tuple[float | None, float | None] | None = None,
) -> list[str]:
    """Build deterministic, injection-safe FFmpeg argument list."""
    spec = FORMAT_SPECS[opts.format]
    args: list[str] = [
        str(ffmpeg_bin),
        "-hide_banner",
        "-nostdin",
        "-loglevel",
        "error",
        "-progress",
        "pipe:1",
        "-nostats",
    ]

    eff_start = opts.trim_start
    eff_end = opts.trim_end
    if trim_bounds is not None:
        sil_start, sil_end = trim_bounds
        if sil_start is not None:
            eff_start = max(eff_start or 0.0, sil_start)
        if sil_end is not None:
            eff_end = min(eff_end, sil_end) if eff_end is not None else sil_end

    if eff_start is not None and eff_start > 0:
        args.extend(["-ss", f"{eff_start:.3f}"])

    args.extend(["-i", str(input_path)])

    if eff_end is not None:
        span = eff_end - (eff_start or 0.0)
        if span > 0.1:
            args.extend(["-t", f"{span:.3f}"])

    args.extend(["-map", "0:a:0", "-vn", "-sn", "-dn", "-map_metadata", "-1"])

    if can_stream_copy(probe, opts) and trim_bounds is None:
        args.extend(["-c:a", "copy"])
    else:
        args.extend(["-c:a", spec.codec])
        if opts.format == "mp3":
            if opts.bitrate_mode == "vbr":
                q = 2 if opts.vbr_quality is None else opts.vbr_quality
                args.extend(["-q:a", str(q)])
            else:
                args.extend(["-b:a", f"{opts.bitrate_kbps or 192}k"])
        elif opts.format == "flac":
            args.extend(["-compression_level", "5"])
        elif opts.format == "opus":
            args.extend(["-vbr", "on", "-b:a", f"{opts.bitrate_kbps or 160}k"])
        elif opts.format != "wav":
            args.extend(["-b:a", f"{opts.bitrate_kbps or 192}k"])

        if opts.channels is not None:
            args.extend(["-ac", str(opts.channels)])

        # Determine target sample rate; loudnorm resamples internally to 192 kHz so -ar is mandatory
        target_sr = opts.sample_rate
        if opts.format == "opus":
            target_sr = 48000
        elif opts.normalize and target_sr is None:
            src_sr = probe.primary_audio.sample_rate if probe.primary_audio else None
            base_sr = src_sr or 44100
            if opts.format == "mp3":
                target_sr = min(base_sr, 48000)
            else:
                target_sr = base_sr

        if target_sr is not None:
            args.extend(["-ar", str(target_sr)])

        if opts.normalize:
            args.extend(["-af", "loudnorm=I=-14:TP=-1.5:LRA=11"])

    if spec.muxer:
        args.extend(["-f", spec.muxer])
    if spec.extra_mux_flags:
        args.extend(spec.extra_mux_flags)

    args.extend(["-y", str(output_path)])
    return args


def convert_audio(
    input_path: Path,
    output_path: Path,
    opts: ConversionOptions,
    probe: ProbeResult,
    *,
    on_progress: Callable[[float], None] | None = None,
    cancel_event: threading.Event | None = None,
    timeout_sec: float = 3600.0,
    settings: Settings | None = None,
) -> tuple[float | None, bool]:
    """Execute FFmpeg conversion and report real percentage progress.

    Returns (effective_dur, stream_copied).
    """
    ffmpeg = require_ffmpeg(settings)

    trim_bounds: tuple[float | None, float | None] | None = None
    if opts.remove_silence and not opts.car_mode:
        sil = detect_silence_bounds(
            input_path,
            probe.duration_sec,
            cancel_event=cancel_event,
            settings=settings,
        )
        if cancel_event is not None and cancel_event.is_set():
            raise AppError(
                code="JOB_CANCELLED", message="Conversion was cancelled.", status_code=499
            )
        if sil != (None, None):
            trim_bounds = sil

    copied = can_stream_copy(probe, opts) and trim_bounds is None
    args = build_ffmpeg_args(
        ffmpeg,
        input_path,
        output_path,
        opts,
        probe,
        trim_bounds=trim_bounds,
    )

    # Effective target duration for progress computation
    eff_dur = probe.duration_sec
    if eff_dur is not None:
        start = opts.trim_start or 0.0
        end = opts.trim_end if opts.trim_end is not None else eff_dur
        if trim_bounds is not None:
            if trim_bounds[0] is not None:
                start = max(start, trim_bounds[0])
            if trim_bounds[1] is not None:
                end = min(end, trim_bounds[1])
        eff_dur = max(0.1, end - start)

    def _on_line(line: str) -> None:
        if on_progress is None:
            return
        if "=" not in line:
            return
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip()
        if key == "out_time_us" and eff_dur and eff_dur > 0:
            try:
                sec = int(val) / 1_000_000.0
                pct = min(99.5, max(0.0, (sec / eff_dur) * 100.0))
                on_progress(pct)
            except ValueError:
                pass
        elif key == "out_time_ms" and eff_dur and eff_dur > 0:
            try:
                sec = int(val) / 1_000_000.0
                pct = min(99.5, max(0.0, (sec / eff_dur) * 100.0))
                on_progress(pct)
            except ValueError:
                pass
        elif key == "progress" and val == "end":
            on_progress(100.0)

    res = run_process(
        args,
        timeout=timeout_sec,
        cancel_event=cancel_event,
        on_stdout_line=_on_line,
        capture_stdout=False,
    )
    if res.cancelled:
        raise AppError(code="JOB_CANCELLED", message="Conversion was cancelled.", status_code=499)
    if res.timed_out:
        raise AppError(
            code="CONVERSION_TIMEOUT",
            message="FFmpeg conversion exceeded maximum allowed time.",
            status_code=504,
        )
    if res.returncode != 0 or not output_path.is_file() or output_path.stat().st_size == 0:
        raise AppError(
            code="CONVERSION_FAILED",
            message="FFmpeg failed to convert media file.",
            status_code=500,
            details={"stderr": res.stderr[-500:] if res.stderr else ""},
        )
    return eff_dur, copied


def verify_output(
    output_path: Path,
    opts: ConversionOptions,
    *,
    expected_duration_sec: float | None = None,
    was_stream_copied: bool = False,
    settings: Settings | None = None,
) -> ProbeResult:
    """Verify converted output with FFprobe (codec, duration, channels, sample rate, bitrate)."""
    probe = probe_media(output_path, settings=settings, require_audio=True)
    audio = probe.primary_audio
    if audio is None:
        raise AppError(
            code="VERIFY_FAILED",
            message="Verified output contains no audio stream.",
            status_code=500,
        )

    expected_codec = FORMAT_SPECS[opts.format].expected_ffprobe_codec
    if audio.codec_name != expected_codec:
        raise AppError(
            code="VERIFY_FAILED",
            message=f"Expected codec '{expected_codec}', found '{audio.codec_name}'.",
            status_code=500,
        )

    if expected_duration_sec and expected_duration_sec > 1.0 and probe.duration_sec is not None:
        tolerance = max(1.5, expected_duration_sec * 0.02)
        if abs(probe.duration_sec - expected_duration_sec) > tolerance:
            raise AppError(
                code="VERIFY_FAILED",
                message=(
                    f"Output duration ({probe.duration_sec:.2f}s) deviates from expected "
                    f"({expected_duration_sec:.2f}s)."
                ),
                status_code=500,
            )

    if not was_stream_copied:
        if opts.channels is not None and audio.channels != opts.channels:
            raise AppError(
                code="VERIFY_FAILED",
                message=f"Expected {opts.channels} channels, got {audio.channels}.",
                status_code=500,
            )
        expected_sr = 48000 if opts.format == "opus" else opts.sample_rate
        if expected_sr is not None and audio.sample_rate != expected_sr:
            raise AppError(
                code="VERIFY_FAILED",
                message=f"Expected sample rate {expected_sr} Hz, got {audio.sample_rate} Hz.",
                status_code=500,
            )
        if (
            opts.bitrate_mode == "cbr"
            and opts.bitrate_kbps
            and opts.format in ("mp3", "ogg")
            and probe.audio_bitrate_kbps is not None
        ):
            tolerance_kbps = max(12.0, opts.bitrate_kbps * 0.10)
            if abs(probe.audio_bitrate_kbps - opts.bitrate_kbps) > tolerance_kbps:
                raise AppError(
                    code="VERIFY_FAILED",
                    message=(
                        f"Expected CBR bitrate ~{opts.bitrate_kbps} kbps, "
                        f"got {probe.audio_bitrate_kbps} kbps."
                    ),
                    status_code=500,
                )

    return probe
