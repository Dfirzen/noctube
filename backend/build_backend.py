import shutil
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
RUNTIME_DIR = BACKEND_DIR / "dist" / "backend_runtime"
sys.path.insert(0, str(ROOT_DIR))


def copy_backend_sources() -> None:
    shutil.copytree(
        BACKEND_DIR,
        RUNTIME_DIR / "backend",
        ignore=shutil.ignore_patterns("build", "dist", "bin", "__pycache__", "*.pyc"),
    )


def configure_embedded_python() -> None:
    version = f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}"
    archive = BACKEND_DIR / "build" / f"python-{version}-embed-amd64.zip"
    archive.parent.mkdir(parents=True, exist_ok=True)
    if not archive.exists():
        url = f"https://www.python.org/ftp/python/{version}/python-{version}-embed-amd64.zip"
        print(f"Baixando runtime oficial do Python {version}...")
        urllib.request.urlretrieve(url, archive)
    with zipfile.ZipFile(archive) as package:
        package.extractall(RUNTIME_DIR)
    stdlib_zip = next(RUNTIME_DIR.glob("python*.zip")).name
    next(RUNTIME_DIR.glob("python*._pth")).write_text(
        f"{stdlib_zip}\n.\nLib/site-packages\nimport site\n", encoding="utf-8"
    )


def install_runtime_dependencies() -> None:
    site_packages = RUNTIME_DIR / "Lib" / "site-packages"
    site_packages.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [sys.executable, "-m", "pip", "install", "--disable-pip-version-check",
         "--upgrade", "--target", str(site_packages), "yt-dlp[default]>=2026.8.19"],
        check=True,
        cwd=ROOT_DIR,
    )


def build() -> None:
    from backend.utils.ffmpeg_helper import ensure_local_ffmpeg

    ffmpeg_path = ensure_local_ffmpeg()
    if not ffmpeg_path:
        raise RuntimeError("FFmpeg não encontrado para empacotamento.")
    node_path = shutil.which("node")
    if not node_path:
        raise RuntimeError("Instale Node 22+ para incluir o runtime no aplicativo.")
    node_version = subprocess.check_output([node_path, "--version"], text=True).strip()
    if int(node_version.lstrip("v").split(".")[0]) < 22:
        raise RuntimeError("O empacotamento exige Node 22 ou superior.")

    if RUNTIME_DIR.exists():
        shutil.rmtree(RUNTIME_DIR)
    RUNTIME_DIR.mkdir(parents=True)
    configure_embedded_python()
    install_runtime_dependencies()
    copy_backend_sources()
    shutil.copyfile(ffmpeg_path, RUNTIME_DIR / "ffmpeg.exe")
    shutil.copyfile(node_path, RUNTIME_DIR / "node.exe")

    print(f"Runtime oficial do Python: {RUNTIME_DIR / 'python.exe'}")
    print(f"FFmpeg incluído: {RUNTIME_DIR / 'ffmpeg.exe'}")
    print(f"Runtime JavaScript incluído: Node {node_version}")
    print("Motor autônomo preparado com sucesso.")


if __name__ == "__main__":
    build()
