import os
import re
import shutil
import subprocess
import sys
import time
from functools import lru_cache
from pathlib import Path

import yt_dlp
from yt_dlp.postprocessor.ffmpeg import FFmpegPostProcessor, FFmpegPostProcessorError

from .base import (BaseProvider, VideoInfo, DownloadOptions, AuthOptions, ProviderError,
                   VideoUnavailableError, PrivateVideoError, AgeRestrictedError,
                   GeoRestrictedError, LiveStreamError, NetworkError,
                   BotDetectionError, CookiesBrowserError)
from ..utils.ffmpeg_helper import get_ffmpeg_dir, get_ffmpeg_path
from ..utils.hardware import VAAPI_DEVICE, hardware_candidates

YOUTUBE_REGEX = re.compile(r'^(https?://)?(www\.|m\.|music\.)?(youtube\.com/(watch\?.*v=|shorts/|embed/|v/|live/)|youtu\.be/)([\w-]{11})(?:[?&#/]|$)', re.I)
VALID_BROWSERS = {'chrome', 'edge', 'firefox', 'brave', 'opera', 'vivaldi', 'safari', 'chromium'}


def _hidden_process_flags():
    return subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0


@lru_cache(maxsize=4)
def available_ffmpeg_encoders(ffmpeg_path):
    """Return encoder names once per FFmpeg binary for this process."""
    try:
        result = subprocess.run(
            [ffmpeg_path, '-hide_banner', '-encoders'], capture_output=True, text=True,
            encoding='utf-8', errors='replace', creationflags=_hidden_process_flags(), timeout=15,
        )
    except (OSError, subprocess.SubprocessError):
        return frozenset()
    encoders = set()
    for line in (result.stdout + result.stderr).splitlines():
        parts = line.split()
        if len(parts) >= 2 and len(parts[0]) == 6 and parts[0][0] in 'VAS':
            encoders.add(parts[1])
    return frozenset(encoders)


@lru_cache(maxsize=1)
def detected_gpu_vendors():
    """Detect installed display adapters once; encoder availability is checked separately."""
    names = ''
    commands = []
    if os.name == 'nt':
        commands = [[
            'powershell.exe', '-NoProfile', '-NonInteractive', '-Command',
            '(Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue).Name',
        ], ['wmic.exe', 'path', 'win32_VideoController', 'get', 'name']]
    else:
        commands = [['lspci']]
    for command in commands:
        try:
            result = subprocess.run(
                command, capture_output=True, text=True, encoding='utf-8', errors='replace',
                creationflags=_hidden_process_flags(), timeout=10,
            )
            if result.stdout.strip():
                names = result.stdout.lower()
                break
        except (OSError, subprocess.SubprocessError):
            continue
    vendors = set()
    if any(name in names for name in ('nvidia', 'geforce', 'quadro')):
        vendors.add('nvidia')
    if any(name in names for name in ('amd', 'radeon', 'advanced micro devices')):
        vendors.add('amd')
    if any(name in names for name in ('intel', 'iris', 'uhd graphics', 'arc graphics')):
        vendors.add('intel')
    return frozenset(vendors)


def select_hardware_encoder(codec, ffmpeg_path):
    """Cross detected hardware with encoders compiled into this FFmpeg build."""
    if codec not in {'h264', 'h265'}:
        return None, None
    candidates = hardware_candidates(
        codec, os.name, Path(VAAPI_DEVICE).exists())
    vendors = detected_gpu_vendors()
    encoders = available_ffmpeg_encoders(ffmpeg_path)
    for vendor, encoder, strategy in candidates:
        if vendor in vendors and encoder in encoders:
            return encoder, strategy
    return None, None


def hardware_capabilities(ffmpeg_path=None):
    """Describe the best H.264/H.265 acceleration available on this computer."""
    ffmpeg_path = ffmpeg_path or get_ffmpeg_path()
    strategies = []
    encoders = {}
    for codec in ('h264', 'h265'):
        encoder, strategy = select_hardware_encoder(codec, ffmpeg_path)
        encoders[codec] = encoder
        if strategy and strategy not in strategies:
            strategies.append(strategy)
    preferred = strategies[0] if strategies else 'cpu'
    labels = {'nvenc': 'NVIDIA NVENC', 'amf': 'AMD AMF', 'qsv': 'Intel QSV', 'vaapi': 'VAAPI', 'cpu': 'CPU'}
    return {
        'strategy': preferred,
        'label': labels[preferred],
        'hardware_accelerated': preferred != 'cpu',
        'video_encoders': encoders,
        'gpu_vendors': sorted(detected_gpu_vendors()),
    }


def javascript_runtimes():
    # O main process do Electron aponta NOCTUBE_JS_RUNTIME_PATH para o
    # próprio binário do Electron (que vira Node com
    # ELECTRON_RUN_AS_NODE=1, herdado pelo yt-dlp): assim o pacote não
    # depende de Node/Deno instalados no sistema.
    electron_node = os.environ.get('NOCTUBE_JS_RUNTIME_PATH', '')
    if electron_node and Path(electron_node).is_file():
        return {'node': {'path': electron_node}}
    bundled_node = Path(sys.executable).parent / ('node.exe' if os.name == 'nt' else 'node')
    result = {}
    for name in ('deno', 'node'):
        path = str(bundled_node) if name == 'node' and bundled_node.is_file() else shutil.which(name)
        if path:
            result[name] = {'path': path}
    if not result:
        raise ProviderError('O motor JavaScript não foi encontrado. Reinstale o aplicativo; em desenvolvimento, instale Node 22+ ou Deno 2.3+.', code='JS_RUNTIME_MISSING')
    return result


def validate_options(options):
    values = {'mode': {'video', 'audio'}, 'video_format': {'mp4', 'mkv', 'webm'},
              'video_codec': {'auto', 'h264', 'h265', 'av1', 'vp9'},
              'video_fps': {'original', '24', '25', '30', '50', '60'},
              'video_profile': {'custom', 'compatibility'},
              'audio_codec_in_video': {'auto', 'aac', 'mp3', 'opus', 'flac'},
              'audio_format': {'mp3', 'aac', 'm4a', 'flac', 'wav', 'opus'},
              'audio_bitrate': {'128', '192', '256', '320'}}
    for field, allowed in values.items():
        if getattr(options, field) not in allowed:
            raise ProviderError(f'Configuração inválida: {field}.', code='INVALID_OPTIONS')
    if options.quality_height is not None and (type(options.quality_height) is not int or not 144 <= options.quality_height <= 8640):
        raise ProviderError('Resolução inválida.', code='INVALID_OPTIONS')
    if options.mode == 'video' and options.video_format == 'webm' and (options.video_codec not in {'auto', 'av1', 'vp9'} or options.audio_codec_in_video not in {'auto', 'opus'}):
        raise ProviderError('WebM exige vídeo VP9/AV1 e áudio Opus. Ajuste as configurações de mídia.', code='INCOMPATIBLE_FORMAT')


class OutputVideoPP(FFmpegPostProcessor):
    """Remux compatible streams and transcode only streams that need conversion."""
    def __init__(self, downloader, options, progress_hook=None):
        super().__init__(downloader)
        self.options = options
        self.progress_hook = progress_hook

    def _report_strategy(self, strategy, fallback=False):
        labels = {'copy': 'Cópia direta', 'nvenc': 'NVIDIA NVENC', 'amf': 'AMD AMF',
                  'qsv': 'Intel QSV', 'vaapi': 'VAAPI', 'cpu': 'CPU'}
        label = labels[strategy]
        if not self.progress_hook:
            return
        message = 'Finalizando sem recodificar o vídeo...' if strategy == 'copy' else f'Convertendo vídeo com {label}...'
        self.progress_hook({
            'status': 'processing', 'phase': 'conversion', 'percent': 0,
            'conversion_percent': 0, 'message': message,
            'conversion_strategy': strategy, 'conversion_label': label,
            'hardware_accelerated': strategy in {'nvenc', 'amf', 'qsv', 'vaapi'},
            'fallback': fallback,
        })

    def _report_conversion_progress(self, seconds, duration, speed, started_at):
        if not self.progress_hook:
            return
        percent = min(100.0, seconds / duration * 100) if duration > 0 else 0.0
        elapsed = max(time.monotonic() - started_at, 0.001)
        eta = max((elapsed / percent) * (100 - percent), 0) if percent > 0 else 0
        label = {'copy': 'Cópia direta', 'nvenc': 'NVIDIA NVENC', 'amf': 'AMD AMF',
                 'qsv': 'Intel QSV', 'vaapi': 'VAAPI', 'cpu': 'CPU'}[self._active_strategy]
        message = 'Finalizando sem recodificar o vídeo...' if self._active_strategy == 'copy' else f'Convertendo vídeo com {label}...'
        self.progress_hook({
            'status': 'processing', 'phase': 'conversion', 'percent': round(percent, 1),
            'conversion_percent': round(percent, 1), 'conversion_seconds': seconds,
            'conversion_duration': duration, 'conversion_speed': speed or '',
            'eta_seconds': round(eta), 'message': message,
            'conversion_strategy': self._active_strategy, 'conversion_label': label,
            'hardware_accelerated': self._active_strategy in {'nvenc', 'amf', 'qsv', 'vaapi'},
            'fallback': self._active_fallback,
        })

    def _ffmpeg_command(self, path, out_path, opts):
        # Decode on the GPU too: with CPU decode of 4K VP9/AV1 the
        # encoder starves (~1.4x observed); hwaccel keeps frames in
        # VAAPI surfaces end to end. CPU fallback covers failures.
        # -hwaccel_device pins decoding to the same render node used by
        # the filter/encoder (without it FFmpeg may pick another device
        # or silently fall back), and extra_hw_frames keeps enough
        # decode surfaces in flight so decode/VPP/encode can overlap
        # instead of stalling on a tiny surface pool at 4K60.
        device_args = (['-vaapi_device', VAAPI_DEVICE,
                        '-hwaccel', 'vaapi',
                        '-hwaccel_device', VAAPI_DEVICE,
                        '-hwaccel_output_format', 'vaapi',
                        '-extra_hw_frames', '16']
                       if any('vaapi' in str(opt) for opt in opts) else [])
        # faststart only makes sense for MP4/MOV and costs a second pass
        # over the whole file; skip it for MKV/WebM.
        container_args = (['-movflags', '+faststart']
                          if str(out_path).lower().endswith(('.mp4', '.mov', '.m4v'))
                          else [])
        return [self.executable, '-y', '-hide_banner', '-loglevel', 'error', '-nostats',
                '-progress', 'pipe:1', *device_args, '-i', path, *opts,
                *container_args, out_path]

    def run_ffmpeg(self, path, out_path, opts, **kwargs):
        """Run FFmpeg with machine-readable progress for the conversion phase."""
        self.check_version()
        cmd = self._ffmpeg_command(path, out_path, opts)
        self.write_debug(f'[Noctube] ffmpeg progress command: {cmd!r}')
        process = subprocess.Popen(
            cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, stdin=subprocess.DEVNULL,
            text=True, encoding='utf-8', errors='replace', bufsize=1,
            creationflags=_hidden_process_flags(),
        )
        started_at = time.monotonic()
        seconds = 0.0
        speed = ''
        for raw_line in process.stdout:
            key, separator, value = raw_line.strip().partition('=')
            if not separator:
                continue
            if key in {'out_time_us', 'out_time_ms'}:
                try:
                    seconds = max(seconds, int(value) / 1_000_000)
                except ValueError:
                    pass
            elif key == 'speed':
                speed = value
            elif key == 'progress':
                if value == 'end':
                    seconds = self._active_duration or seconds
                self._report_conversion_progress(seconds, self._active_duration, speed, started_at)
        stderr = process.stderr.read()
        returncode = process.wait()
        process.stdout.close()
        process.stderr.close()
        if returncode:
            self.write_debug(stderr)
            detail = stderr.strip().splitlines()[-1] if stderr.strip() else f'FFmpeg encerrou com código {returncode}'
            raise FFmpegPostProcessorError(detail)
        try:
            source_mtime = os.path.getmtime(path)
            os.utime(out_path, (source_mtime, source_mtime))
        except OSError:
            pass
        return stderr

    def _probe_streams(self, source):
        """Inspect the actual merged file using FFmpeg (the bundle has no separate ffprobe)."""
        result = subprocess.run(
            [get_ffmpeg_path(), '-hide_banner', '-i', source], capture_output=True, text=True,
            encoding='utf-8', errors='replace', creationflags=_hidden_process_flags(), timeout=30,
        )
        video_line = next((line for line in result.stderr.splitlines() if ' Video: ' in line), '')
        audio_line = next((line for line in result.stderr.splitlines() if ' Audio: ' in line), '')
        video_codec = re.search(r'Video:\s*([\w]+)', video_line)
        audio_codec = re.search(r'Audio:\s*([\w]+)', audio_line)
        pixel_format = re.search(r'\b(yuvj?\d+p(?:\d+le)?|nv12|p0\d{2}le)\b', video_line)
        dimensions = re.search(r'\b(\d{2,5})x(\d{2,5})(?:\s|\[|,)', video_line)
        fps = re.search(r'([\d.]+)\s*fps\b', video_line)
        duration = re.search(r'Duration:\s*(\d+):(\d+):([\d.]+)', result.stderr)
        return {
            # HDR (PQ/HLG transfer) matters for expectations: converting
            # HDR 10-bit to H.264 8-bit needs a VPP format pass and the
            # result is not tone-mapped (colors can look washed out);
            # keeping HEVC/MKV preserves HDR, often by stream copy.
            'hdr': bool(re.search(r'smpte2084|arib-std-b67', video_line)),
            'video_codec': video_codec.group(1).lower() if video_codec else None,
            'audio_codec': audio_codec.group(1).lower() if audio_codec else None,
            'pixel_format': pixel_format.group(1).lower() if pixel_format else None,
            'width': int(dimensions.group(1)) if dimensions else None,
            'height': int(dimensions.group(2)) if dimensions else None,
            'fps': float(fps.group(1)) if fps else None,
            'duration': (int(duration.group(1)) * 3600 + int(duration.group(2)) * 60 + float(duration.group(3))) if duration else 0,
        }

    def _video_can_copy(self, stream):
        requested = self.options.video_codec
        aliases = {'h264': {'h264', 'avc1'}, 'h265': {'hevc', 'h265', 'hev1', 'hvc1'},
                   'av1': {'av1', 'av01'}, 'vp9': {'vp9', 'vp09'}}
        if requested != 'auto' and stream['video_codec'] not in aliases[requested]:
            return False
        if self.options.video_profile == 'compatibility':
            # The compatibility preset promises 8-bit 4:2:0 video with even dimensions.
            # CRF, preset, padding and FPS filters only apply when recoding is required.
            if stream['pixel_format'] != 'yuv420p':
                return False
            if not stream['width'] or not stream['height'] or stream['width'] % 2 or stream['height'] % 2:
                return False
            return stream.get('fps') is not None and stream['fps'] <= 30.01
        requested_fps = self._requested_fps()
        if requested_fps and not self._fps_matches(stream.get('fps'), requested_fps):
            return False
        return True

    def _requested_fps(self):
        return None if self.options.video_fps == 'original' else int(self.options.video_fps)

    @staticmethod
    def _fps_matches(actual, requested):
        # 23.976/29.97/59.94 are the standard fractional forms of 24/30/60 FPS.
        return actual is not None and abs(float(actual) - requested) <= max(0.1, requested * 0.01)

    def _target_video_codec(self, stream):
        if self.options.video_codec != 'auto':
            return self.options.video_codec
        source = stream.get('video_codec')
        for codec, aliases in {'h264': {'h264', 'avc1'}, 'h265': {'hevc', 'h265', 'hev1', 'hvc1'},
                               'av1': {'av1', 'av01'}, 'vp9': {'vp9', 'vp09'}}.items():
            if source in aliases:
                return codec
        return 'h264'

    def _audio_can_copy(self, stream):
        requested = self.options.audio_codec_in_video
        if requested == 'auto':
            return True
        aliases = {'aac': {'aac', 'mp4a'}, 'mp3': {'mp3'}, 'opus': {'opus'}, 'flac': {'flac'}}
        return stream['audio_codec'] in aliases[requested]

    def _cpu_video_args(self, codec):
        if codec == 'h264':
            return ['-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-pix_fmt', 'yuv420p']
        if codec == 'h265':
            return ['-c:v', 'libx265', '-crf', '22', '-preset', 'fast', '-pix_fmt', 'yuv420p']
        if codec == 'av1':
            return ['-c:v', 'libaom-av1', '-crf', '28', '-b:v', '0', '-cpu-used', '6', '-pix_fmt', 'yuv420p']
        return ['-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-pix_fmt', 'yuv420p']

    def _hardware_video_args(self, encoder, strategy, codec):
        quality = '18' if codec == 'h264' else '22'
        if strategy == 'nvenc':
            return ['-c:v', encoder, '-preset', 'p5', '-cq', quality, '-b:v', '0', '-pix_fmt', 'yuv420p']
        if strategy == 'vaapi':
            # QP 18 at 4K60 produces a huge bitrate and keeps the VCN
            # entropy stage saturated (~1.9x observed on an RX 7800 XT);
            # 20/24 is still visually transparent for downloaded video
            # and encodes noticeably faster. async_depth lets more
            # frames stay in flight; B-frames off avoids the extra
            # reference/reorder work Mesa does poorly at 4K.
            vaapi_quality = '20' if codec == 'h264' else '24'
            return ['-c:v', encoder, '-qp', vaapi_quality,
                    '-async_depth', '4', '-bf', '0']
        if strategy == 'amf':
            return ['-c:v', encoder, '-quality', 'quality', '-rc', 'cqp', '-qp_i', quality, '-qp_p', quality,
                    '-pix_fmt', 'yuv420p']
        return ['-c:v', encoder, '-preset', 'medium', '-global_quality', quality, '-pix_fmt', 'nv12']

    def _conversion_args(self, stream, force_cpu=False):
        args = ['-map', '0:v:0', '-map', '0:a:0']
        codec = self._target_video_codec(stream)
        video_copy = self._video_can_copy(stream)
        strategy = 'copy'
        hardware = False
        if video_copy:
            args += ['-c:v', 'copy']
        else:
            encoder, hardware_strategy = (None, None)
            if not force_cpu:
                encoder, hardware_strategy = select_hardware_encoder(codec, get_ffmpeg_path())
            if encoder:
                args += self._hardware_video_args(encoder, hardware_strategy, codec)
                strategy, hardware = hardware_strategy, True
            else:
                args += self._cpu_video_args(codec)
                strategy = 'cpu'
            # Filters and frame-rate changes require decoded frames and therefore only
            # belong on actual transcodes, never on a stream-copy path.
            if strategy == 'vaapi':
                # A VPP pass at 4K is real work: skip it when the decoded
                # surface already matches the encoder (8-bit NV12 for
                # H.264, P010 kept for HEVC Main10/HDR). When a format
                # conversion is unavoidable (e.g. HDR 10-bit -> H.264),
                # mode=fast avoids the default HQ scaler, which was
                # pure overhead for a same-size format change.
                pixel_format = stream.get('pixel_format') or ''
                ten_bit = '10' in pixel_format or pixel_format.startswith('p0')
                odd_dimensions = bool(stream.get('width') and stream.get('height')
                                      and (stream['width'] % 2 or stream['height'] % 2))
                if codec == 'h265' and ten_bit and not odd_dimensions:
                    pass  # P010 surfaces go straight to hevc_vaapi (HDR preserved)
                elif ten_bit or odd_dimensions or pixel_format not in {'yuv420p', 'nv12', 'yuvj420p'}:
                    target_format = 'p010' if codec == 'h265' and ten_bit else 'nv12'
                    args += ['-vf', f'scale_vaapi=format={target_format}:mode=fast']
            else:
                args += ['-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2']
            # Only force an output frame rate when it actually changes:
            # '-r 60' on a 60 fps source still makes FFmpeg run CFR
            # duplicate/drop bookkeeping on every frame.
            requested_fps = self._requested_fps()
            if self.options.video_profile == 'compatibility':
                if stream.get('fps') is not None and stream['fps'] > 30.01:
                    args += ['-r', '30']
            elif requested_fps and not self._fps_matches(stream.get('fps'), requested_fps):
                args += ['-r', str(requested_fps)]
        if codec == 'h265' and self.options.video_format == 'mp4':
            args += ['-tag:v', 'hvc1']

        audio = self.options.audio_codec_in_video
        if self._audio_can_copy(stream):
            args += ['-c:a', 'copy']
        else:
            encoder, bitrate = {'aac': ['aac', '192k'], 'mp3': ['libmp3lame', '320k'],
                                'opus': ['libopus', '160k'], 'flac': ['flac', None]}[audio]
            args += ['-c:a', encoder]
            if bitrate:
                args += ['-b:a', bitrate]
            args += ['-ac', '2']
        return args, strategy, hardware

    def run(self, info):
        source = info['filepath']
        target = str(Path(source).with_suffix('.' + self.options.video_format))
        temporary = str(Path(target).with_suffix('.converting.' + self.options.video_format))
        stream = self._probe_streams(source)
        args, strategy, hardware = self._conversion_args(stream)
        self._active_duration = float(info.get('duration') or stream.get('duration') or 0)
        self._active_strategy = strategy
        self._active_fallback = False
        self.write_debug(f'[Noctube] video conversion strategy: {strategy}')
        self._report_strategy(strategy)
        try:
            try:
                self.run_ffmpeg(source, temporary, args)
            except Exception:
                if not hardware:
                    raise
                if os.path.isfile(temporary):
                    os.remove(temporary)
                fallback_args, _, _ = self._conversion_args(stream, force_cpu=True)
                self.write_debug('[Noctube] hardware encoder failed; retrying with CPU')
                self._active_strategy = 'cpu'
                self._active_fallback = True
                self._report_strategy('cpu', fallback=True)
                self.run_ffmpeg(source, temporary, fallback_args)
            os.replace(temporary, target)
        finally:
            if os.path.isfile(temporary):
                os.remove(temporary)
        info['filepath'], info['ext'] = target, self.options.video_format
        return ([] if os.path.abspath(source) == os.path.abspath(target) else [source]), info


class YouTubeProvider(BaseProvider):
    # Motor genérico do yt-dlp: qualquer link http(s) é tentado, sem lista
    # de sites permitidos/bloqueados (limites técnicos como DRM continuam).
    def can_handle(self, url):
        return isinstance(url, str) and url.strip().lower().startswith(('http://', 'https://'))

    def _get_base_ydl_opts(self, browser=None, cookie_file=None):
        opts = {'quiet': True, 'no_color': True, 'noprogress': True, 'noplaylist': True,
                'windowsfilenames': True, 'socket_timeout': 30, 'retries': 3, 'fragment_retries': 3,
                'ffmpeg_location': get_ffmpeg_dir(), 'js_runtimes': javascript_runtimes()}
        if cookie_file:
            if not os.path.isfile(cookie_file):
                raise CookiesBrowserError('O arquivo de cookies não existe. Atualize o caminho em Configurações ou escolha Sem cookies.', code='COOKIES_NOT_FOUND')
            opts['cookiefile'] = cookie_file
        elif browser and browser != 'none':
            if browser.lower() not in VALID_BROWSERS:
                raise CookiesBrowserError('Navegador não suportado.', code='INVALID_BROWSER')
            opts['cookiesfrombrowser'] = (browser.lower(),)
        return opts

    def _handle_yt_dlp_error(self, error, browser=None, cookie_file=None):
        if isinstance(error, ProviderError):
            raise error
        message = str(error).lower()
        if 'netscape' in message or ('cookie file' in message and 'format' in message):
            raise CookiesBrowserError('Arquivo de cookies inválido. Selecione um arquivo Netscape em Configurações ou tente Sem cookies.', code='INVALID_COOKIE_FORMAT') from error
        if any(term in message for term in ('dpapi', 'decrypt', 'database is locked', 'could not copy', 'cookie database', 'failed to load cookies', 'could not find cookies')):
            raise CookiesBrowserError('Não foi possível ler os cookies do navegador. Em Configurações, tente Sem cookies ou selecione um arquivo exportado.', code='COOKIES_BROWSER_ERROR') from error
        if 'not a bot' in message:
            raise BotDetectionError('O YouTube pediu verificação de acesso. Tente novamente; se persistir, configure uma sessão em Configurações > Autenticação no YouTube.') from error
        if 'private video' in message or "sign in if you've been granted access" in message:
            raise PrivateVideoError() from error
        if 'video unavailable' in message or 'video is unavailable' in message:
            raise VideoUnavailableError() from error
        if 'confirm your age' in message or 'age-restricted' in message:
            raise AgeRestrictedError('O vídeo exige confirmação de idade. Configure uma sessão autorizada nas Configurações do aplicativo.') from error
        if 'not available in your country' in message or 'geoblocked' in message:
            raise GeoRestrictedError() from error
        if 'requested format is not available' in message:
            raise ProviderError('O formato ou a resolução não está disponível. Analise novamente e ajuste as configurações de mídia.', code='FORMAT_UNAVAILABLE') from error
        if 'only images' in message or '403' in message:
            raise ProviderError('O site não disponibilizou os fluxos de mídia. Tente novamente ou atualize o aplicativo. Isso não indica, por si só, necessidade de cookies.', code='EXTRACTION_FAILED') from error
        if any(term in message for term in ('timeout', 'connection', 'unable to download webpage')):
            raise NetworkError('Falha ao conectar ao site. Verifique a conexão e tente novamente.') from error
        clean = re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]', '', str(error)).removeprefix('ERROR: ')
        raise ProviderError(f'Não foi possível processar a mídia: {clean}') from error

    def get_info(self, url, auth=None):
        browser, cookie_file = (auth.browser, auth.cookie_file) if auth else (None, None)
        opts = self._get_base_ydl_opts(browser, cookie_file)
        opts['skip_download'] = True
        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                info = ydl.extract_info(url.strip(), download=False)
            if not info or info.get('_type') == 'playlist':
                raise VideoUnavailableError('Informe o link de um vídeo ou áudio individual.')
            if info.get('is_live'):
                raise LiveStreamError()
            qualities = {}
            for item in info.get('formats', []):
                height = item.get('height')
                if not height or height < 144 or item.get('vcodec') in (None, 'none'):
                    continue
                fps = item.get('fps') or 30
                previous = qualities.get(height)
                if not previous or fps > previous['fps']:
                    qualities[height] = {'height': height, 'fps': fps, 'label': f'{height}p', 'resolution': f'{height}p'}
            if not qualities and not any(f.get('acodec') not in (None, 'none') for f in info.get('formats', [])):
                raise ProviderError('Nenhuma faixa de áudio ou vídeo foi encontrada. Tente novamente ou atualize o aplicativo.', code='NO_MEDIA_FORMATS')
            duration = int(info.get('duration') or 0)
            hours, remainder = divmod(duration, 3600)
            minutes, seconds = divmod(remainder, 60)
            thumbnail = info.get('thumbnail') or ''
            if not thumbnail and info.get('thumbnails'):
                thumbnail = max(info['thumbnails'], key=lambda t: (t.get('width') or 0)).get('url', '')
            sizes = [f.get('filesize') or f.get('filesize_approx') for f in info.get('formats', [])]
            sizes = [x for x in sizes if x]
            return VideoInfo(id=info.get('id', ''), url=info.get('webpage_url', url), title=info.get('title', 'Sem título'),
                             thumbnail=thumbnail, duration_seconds=duration,
                             duration_formatted=f'{hours}:{minutes:02d}:{seconds:02d}' if hours else f'{minutes:02d}:{seconds:02d}',
                             author=info.get('uploader') or info.get('channel') or info.get('creator') or info.get('artist') or '',
                             channel_url=info.get('channel_url') or info.get('uploader_url'), view_count=info.get('view_count'), upload_date=info.get('upload_date'),
                             qualities=sorted(qualities.values(), key=lambda q: q['height'], reverse=True),
                             platform=(info.get('extractor_key') or 'web').lower(),
                             audio_only=not qualities,
                             estimated_size_mb=(max(sizes) / 1048576) if sizes else None)
        except Exception as error:
            self._handle_yt_dlp_error(error, browser, cookie_file)

    def download(self, options, progress_hook=None):
        validate_options(options)
        output_dir = os.path.abspath(options.output_dir)
        os.makedirs(output_dir, exist_ok=True)
        # Distinct output names keep conversions from reusing an incompatible prior download.
        profile = options.audio_format + '-' + options.audio_bitrate if options.mode == 'audio' else '-'.join((options.video_profile, options.video_format, options.video_codec, options.video_fps, options.audio_codec_in_video, str(options.quality_height or 'best')))
        opts = self._get_base_ydl_opts(options.browser, options.cookie_file)
        opts.update({'outtmpl': os.path.join(output_dir, f'%(title)s [%(id)s] [{profile}].%(ext)s'), 'updatetime': False})
        final_path = []
        def progress(data):
            if not progress_hook:
                return
            total = data.get('total_bytes') or data.get('total_bytes_estimate') or 0
            downloaded = data.get('downloaded_bytes') or 0
            progress_hook({'status': data.get('status'), 'percent': round(downloaded / total * 100, 2) if total else 0,
                           'downloaded_bytes': downloaded, 'total_bytes': total, 'speed_bytes_sec': data.get('speed') or 0,
                           'eta_seconds': data.get('eta') or 0, 'message': 'Baixando faixa de mídia...'})
        def postprogress(data):
            if progress_hook:
                progress_hook({'status': 'processing', 'phase': 'preparing', 'percent': 0,
                               'message': 'Preparando o arquivo para conversão...'})
        opts['progress_hooks'] = [progress]
        opts['postprocessor_hooks'] = [postprogress]
        opts['post_hooks'] = [final_path.append]
        if options.mode == 'audio':
            opts.update({'format': 'bestaudio/best', 'postprocessors': [
                {'key': 'FFmpegExtractAudio', 'preferredcodec': options.audio_format, 'preferredquality': options.audio_bitrate},
                {'key': 'FFmpegMetadata', 'add_metadata': True}]})
        else:
            height = '[height<=1080]' if options.video_profile == 'compatibility' else (f'[height={options.quality_height}]' if options.quality_height else '')
            # MKV intermediate supports mixed source codecs before final conversion.
            if options.video_format == 'webm' and options.video_codec == 'auto':
                opts['format'] = f'bestvideo{height}[ext=webm]+bestaudio[acodec=opus]/best{height}[ext=webm]/bestvideo+bestaudio/best'
            else:
                exact_resolution = options.video_profile == 'custom' and options.quality_height is not None
                # The compatibility preset caps at 1080p, where H.264/AAC
                # streams usually exist: preferring them lets the final
                # step be a stream copy instead of a full transcode.
                # "Best resolution" deliberately does not do this, since
                # preferring avc1 there would silently cap quality.
                prefer_copyable = exact_resolution or options.video_profile == 'compatibility'
                video_filter = ({'h264': '[vcodec^=avc1]', 'h265': '[vcodec^=hev1]',
                                 'av1': '[vcodec^=av01]', 'vp9': '[vcodec^=vp9]'}.get(options.video_codec, '')
                                if prefer_copyable else '')
                audio_filter = {'aac': '[acodec^=mp4a]', 'opus': '[acodec=opus]'}.get(
                    options.audio_codec_in_video, '')
                if not exact_resolution or options.video_fps == 'original':
                    fps_filter = ''
                else:
                    requested_fps = int(options.video_fps)
                    tolerance = max(1, round(requested_fps * .01))
                    fps_filter = f'[fps>={requested_fps - tolerance}][fps<={requested_fps + tolerance}]'
                preferred_video = f'bestvideo{height}{video_filter}{fps_filter}'
                fallback_video = f'bestvideo{height}'
                preferred_audio = f'bestaudio{audio_filter}'
                # With an exact custom resolution, prefer streams that already match
                # codec/FPS. Presets and "best available" prioritize source resolution.
                opts['format'] = '/'.join(dict.fromkeys([
                    f'{preferred_video}+{preferred_audio}',
                    f'{preferred_video}+bestaudio',
                    f'{fallback_video}+{preferred_audio}',
                    f'{fallback_video}+bestaudio',
                    f'best{height}',
                    'bestvideo+bestaudio',
                    'best',
                ]))
            opts['merge_output_format'] = 'mkv'
            opts['postprocessors'] = [{'key': 'FFmpegMetadata', 'add_metadata': True}]
        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                if options.mode == 'video':
                    ydl.add_post_processor(OutputVideoPP(ydl, options, progress_hook=progress_hook))
                info = ydl.extract_info(options.url.strip(), download=True)
            if not info or info.get('_type') == 'playlist' or not final_path or not os.path.isfile(final_path[-1]):
                raise ProviderError('O processo terminou sem produzir o arquivo final.', code='OUTPUT_MISSING')
            return {'file_path': os.path.abspath(final_path[-1]), 'title': info.get('title', ''), 'duration': info.get('duration'), 'output_dir': output_dir}
        except Exception as error:
            self._handle_yt_dlp_error(error, options.browser, options.cookie_file)
