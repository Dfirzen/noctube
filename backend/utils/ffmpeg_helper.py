import os
import sys
import shutil

def ensure_local_ffmpeg() -> str:
    """Ensures backend/bin/ffmpeg.exe exists by copying from imageio_ffmpeg if needed."""
    bin_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'bin'))
    ffmpeg_exe = os.path.join(bin_dir, 'ffmpeg.exe')
    
    if os.path.exists(ffmpeg_exe):
        return ffmpeg_exe

    try:
        import imageio_ffmpeg
        src = imageio_ffmpeg.get_ffmpeg_exe()
        if src and os.path.exists(src):
            os.makedirs(bin_dir, exist_ok=True)
            shutil.copyfile(src, ffmpeg_exe)
            return ffmpeg_exe
    except Exception:
        pass

    return ""

def get_ffmpeg_path() -> str:
    """
    Locates the FFmpeg binary in the following priority:
    1. Bundled with PyInstaller / Electron extraResources (e.g. backend_engine/_internal/ffmpeg or bin/ffmpeg)
    2. Local backend/bin/ffmpeg.exe
    3. imageio-ffmpeg bundled binary
    4. System PATH ffmpeg
    """
    # 1. Bundled runtime directory (embedded Python or legacy PyInstaller package)
    runtime_ffmpeg = os.path.join(os.path.dirname(sys.executable), 'ffmpeg.exe')
    if os.path.exists(runtime_ffmpeg):
        return os.path.abspath(runtime_ffmpeg)

    # Legacy PyInstaller bundled dir
    if getattr(sys, 'frozen', False):
        base_dir = os.path.dirname(sys.executable)
        candidates = [
            os.path.join(base_dir, 'ffmpeg.exe'),
            os.path.join(base_dir, '..', 'bin', 'ffmpeg.exe'),
            os.path.join(base_dir, 'bin', 'ffmpeg.exe'),
            os.path.join(base_dir, '_internal', 'ffmpeg.exe'),
        ]
        for candidate in candidates:
            if os.path.exists(candidate):
                return os.path.abspath(candidate)

    # 2. Check or ensure local project bin
    local_bin = ensure_local_ffmpeg()
    if local_bin and os.path.exists(local_bin):
        return local_bin

    # 3. Check system PATH
    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg

    # 4. Check raw imageio_ffmpeg path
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
