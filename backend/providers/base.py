from abc import ABC, abstractmethod
from typing import Dict, Any, List, Optional, Callable
from dataclasses import dataclass, field

class ProviderError(Exception):
    """Base exception for provider failures."""
    def __init__(self, message: str, code: str = "UNKNOWN_ERROR"):
        super().__init__(message)
        self.code = code
        self.message = message

class VideoUnavailableError(ProviderError):
    def __init__(self, message: str = "Vídeo indisponível ou excluído."):
        super().__init__(message, code="VIDEO_UNAVAILABLE")

class PrivateVideoError(ProviderError):
    def __init__(self, message: str = "Este vídeo é privado ou requer permissão para acesso."):
        super().__init__(message, code="PRIVATE_VIDEO")

class AgeRestrictedError(ProviderError):
    def __init__(self, message: str = "Este vídeo possui restrição de idade no YouTube. Recomendamos selecionar seu navegador na opção de Cookies para autenticar."):
        super().__init__(message, code="AGE_RESTRICTED")

class GeoRestrictedError(ProviderError):
    def __init__(self, message: str = "Este vídeo não está disponível na sua região geográfica."):
        super().__init__(message, code="GEO_RESTRICTED")

class LiveStreamError(ProviderError):
    def __init__(self, message: str = "Transmissão ao vivo em andamento não pode ser baixada até ser finalizada."):
        super().__init__(message, code="LIVE_STREAM_ACTIVE")

class NetworkError(ProviderError):
    def __init__(self, message: str = "Falha de conexão com a internet ou YouTube."):
        super().__init__(message, code="NETWORK_ERROR")

class BotDetectionError(ProviderError):
    def __init__(self, message: str = "O YouTube exigiu autenticação anti-bot ('Sign in to confirm you’re not a bot'). Selecione seu navegador na opção 'Cookies do Navegador' (ex: Chrome, Firefox, Edge, Brave) para autenticar a requisição."):
        super().__init__(message, code="BOT_DETECTION")

class CookiesBrowserError(ProviderError):
    def __init__(self, message: str, code: str = "COOKIES_ERROR"):
        super().__init__(message, code=code)

@dataclass
class AuthOptions:
    browser: Optional[str] = None      # 'chrome', 'edge', 'firefox', 'brave', 'opera', 'vivaldi', 'safari', 'chromium'
    cookie_file: Optional[str] = None  # path to cookies.txt (future extension)

@dataclass
class VideoQuality:
    resolution: str          # e.g., "1080p", "720p", "4K (2160p)"
    height: int              # e.g., 1080
    fps: Optional[int]       # e.g., 60
    format_id: str           # e.g., "137+140"
    ext: str                 # e.g., "mp4"
    filesize_approx_mb: Optional[float] = None
    vcodec: Optional[str] = None
    vcodec_name: Optional[str] = None # e.g. "H.264", "VP9", "AV1"
    available_codecs: List[str] = field(default_factory=list) # e.g. ["H.264", "VP9", "AV1"]
    acodec: Optional[str] = None
    acodec_name: Optional[str] = None # e.g. "AAC", "Opus"
    label: str = ""

@dataclass
class VideoInfo:
    id: str
    url: str
    title: str
    thumbnail: str
    duration_seconds: int
    duration_formatted: str
    author: str
    channel_url: Optional[str] = None
    view_count: Optional[int] = None
    upload_date: Optional[str] = None
    qualities: List[Dict[str, Any]] = field(default_factory=list)
    available_audio_formats: List[str] = field(default_factory=lambda: ["mp3", "flac", "wav", "aac", "m4a", "opus"])
    platform: str = "web"
    audio_only: bool = False
    estimated_size_mb: Optional[float] = None

@dataclass
class DownloadOptions:
    url: str
    output_dir: str
    mode: str                  # "video" or "audio"
    quality_height: Optional[int] = None # e.g. 1080, 720, 2160
    video_format: str = "mp4"  # mp4, mkv, webm
    video_codec: str = "auto"  # auto, h264, h265, av1, vp9
    video_fps: str = "original" # original, 24, 25, 30, 50, 60
    video_profile: str = "custom" # custom, compatibility
    audio_codec_in_video: str = "auto" # auto, aac, mp3, opus, flac
    audio_format: str = "mp3"  # mp3, flac, wav, aac, m4a, opus
    audio_bitrate: str = "320" # 320, 256, 192, 128
    browser: Optional[str] = None      # for --cookies-from-browser
    cookie_file: Optional[str] = None  # for custom cookies file

class BaseProvider(ABC):
    """
    Abstract base provider interface for multi-platform extensibility.
    Platform implementations (YouTube, Twitch, etc.) inherit from this.
    """

    @abstractmethod
    def can_handle(self, url: str) -> bool:
        """Check whether this provider can handle the given URL."""
        pass

    @abstractmethod
    def get_info(self, url: str, auth: Optional[AuthOptions] = None) -> VideoInfo:
        """Extract video metadata and available qualities."""
        pass

    @abstractmethod
    def download(self, options: DownloadOptions, progress_hook: Optional[Callable[[Dict[str, Any]], None]] = None) -> Dict[str, Any]:
        """Download video/audio with progress callback."""
        pass
