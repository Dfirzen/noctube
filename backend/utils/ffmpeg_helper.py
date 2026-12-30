import os
import sys
import shutil
import stat

IS_WINDOWS = os.name == "nt"
FFMPEG_NAME = "ffmpeg.exe" if IS_WINDOWS else "ffmpeg"


def _make_executable(path: str) -> None:
    if not IS_WINDOWS:
        try:
            mode = os.stat(path).st_mode
            os.chmod(path, mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        except OSError:
            pass


def ensure_local_ffmpeg() -> str:
    """Ensures backend/bin/<ffmpeg> exists by copying from imageio_ffmpeg if needed."""
    bin_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'bin'))
    ffmpeg_path = os.path.join(bin_dir, FFMPEG_NAME)

    if os.path.exists(ffmpeg_path):
        _make_executable(ffmpeg_path)
        return ffmpeg_path

    try:
        import imageio_ffmpeg
        src = imageio_ffmpeg.get_ffmpeg_exe()
        if src and os.path.exists(src):
            os.makedirs(bin_dir, exist_ok=True)
            shutil.copyfile(src, ffmpeg_path)
            _make_executable(ffmpeg_path)
            return ffmpeg_path
    except Exception:
        pass

    return ""


def get_ffmpeg_path() -> str:
    """
    Locates the FFmpeg binary in the following priority:
    1. Bundled runtime directory (next to the Python executable;
       Windows embedded runtime — on Linux sys.executable is the
       system python3, so this is usually /usr/bin/ffmpeg)
    2. Legacy PyInstaller bundled directories
    3. System PATH ffmpeg (Linux: the distro build is the one with
       VAAPI; the static imageio-ffmpeg binary has no hardware
       encoders and must never shadow it)
    4. Local backend/bin/<ffmpeg>
    5. imageio-ffmpeg bundled binary
    """
    runtime_ffmpeg = os.path.join(os.path.dirname(sys.executable), FFMPEG_NAME)
    if os.path.exists(runtime_ffmpeg):
        return os.path.abspath(runtime_ffmpeg)

    if getattr(sys, 'frozen', False):
        base_dir = os.path.dirname(sys.executable)
        candidates = [
            os.path.join(base_dir, FFMPEG_NAME),
            os.path.join(base_dir, '..', 'bin', FFMPEG_NAME),
            os.path.join(base_dir, 'bin', FFMPEG_NAME),
            os.path.join(base_dir, '_internal', FFMPEG_NAME),
        ]
        for candidate in candidates:
            if os.path.exists(candidate):
                return os.path.abspath(candidate)

    if not IS_WINDOWS:
        system_ffmpeg = shutil.which("ffmpeg")
        if system_ffmpeg:
            return system_ffmpeg

    local_bin = ensure_local_ffmpeg()
    if local_bin and os.path.exists(local_bin):
        return local_bin

    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg

    try:
        import imageio_ffmpeg
        imageio_bin = imageio_ffmpeg.get_ffmpeg_exe()
        if imageio_bin and os.path.exists(imageio_bin):
            return os.path.abspath(imageio_bin)
    except Exception:
        pass

    return "ffmpeg"


def get_ffmpeg_dir() -> str:
    """Returns the directory containing ffmpeg binary for yt-dlp's ffmpeg_location."""
    ffmpeg_path = get_ffmpeg_path()
    if os.path.isabs(ffmpeg_path) and os.path.exists(ffmpeg_path):
        return os.path.dirname(ffmpeg_path)
    return ffmpeg_path
