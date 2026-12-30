import sys
import os
import json
import base64
import argparse
from typing import Dict, Any

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.providers.registry import registry
from backend.providers.base import DownloadOptions, AuthOptions, ProviderError
from backend.providers.youtube import hardware_capabilities

# Force UTF-8 output on Windows
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    except Exception:
        pass

def send_json(data: Dict[str, Any]) -> None:
    print(json.dumps(data, ensure_ascii=False), flush=True)

def handle_info(url: str, browser: str = "", cookie_file: str = "") -> None:
    try:
        if not url:
            send_json({"type": "error", "success": False, "error": "URL não fornecida", "code": "EMPTY_URL"})
            return

        auth = AuthOptions(
            browser=browser.strip().lower() if browser and browser.strip().lower() != "none" else None,
            cookie_file=cookie_file.strip() if cookie_file else None
        )

        provider = registry.get_provider(url)
        info = provider.get_info(url, auth=auth)
        
        info_dict = {
            "id": info.id,
            "url": info.url,
            "title": info.title,
            "thumbnail": info.thumbnail,
            "duration_seconds": info.duration_seconds,
            "duration_formatted": info.duration_formatted,
            "author": info.author,
            "channel_url": info.channel_url,
            "view_count": info.view_count,
            "upload_date": info.upload_date,
            "qualities": info.qualities,
            "available_audio_formats": info.available_audio_formats,
            "platform": info.platform,
            "audio_only": info.audio_only,
            "estimated_size_mb": info.estimated_size_mb
        }
        send_json({"type": "info", "success": True, "data": info_dict})
    except ProviderError as pe:
        send_json({"type": "error", "success": False, "error": pe.message, "code": pe.code})
    except Exception as e:
        send_json({"type": "error", "success": False, "error": f"Erro inesperado: {str(e)}", "code": "UNEXPECTED_ERROR"})

def handle_download(payload_str: str) -> None:
    try:
        if not payload_str or payload_str == "-":
            payload_str = sys.stdin.read()

        data = json.loads(payload_str)
        if not isinstance(data, dict):
            send_json({"type": "error", "success": False, "error": "Payload inválido", "code": "PAYLOAD_ERROR"})
            return
        url = data.get("url") if isinstance(data.get("url"), str) else None
        if not url:
            send_json({"type": "error", "success": False, "error": "URL não fornecida", "code": "EMPTY_URL"})
            return

        output_dir = data.get("output_dir") if isinstance(data.get("output_dir"), str) and data.get("output_dir") else os.path.expanduser("~/Downloads")
        mode = data.get("mode", "video")
        quality_height = data.get("quality_height")
        video_format = data.get("video_format", "mp4")
        video_codec = data.get("video_codec", "auto")
        video_fps = data.get("video_fps", "original")
        video_profile = data.get("video_profile", "custom")
        audio_codec_in_video = data.get("audio_codec_in_video", "auto")
        audio_format = data.get("audio_format", "mp3")
        audio_bitrate = data.get("audio_bitrate", "320")
        browser_raw = data.get("browser") if isinstance(data.get("browser"), str) else None
        browser = browser_raw.strip().lower() if browser_raw and browser_raw.strip().lower() != "none" else None
        cookie_file_raw = data.get("cookie_file") or data.get("cookieFile")
        if not isinstance(cookie_file_raw, str):
            cookie_file_raw = None
        cookie_file = cookie_file_raw.strip() if cookie_file_raw else None

        options = DownloadOptions(
            url=url,
            output_dir=output_dir,
            mode=mode,
            quality_height=quality_height,
            video_format=video_format,
            video_codec=video_codec,
            video_fps=video_fps,
            video_profile=video_profile,
            audio_codec_in_video=audio_codec_in_video,
            audio_format=audio_format,
            audio_bitrate=audio_bitrate,
            browser=browser,
            cookie_file=cookie_file
        )

        def progress_callback(progress_data: Dict[str, Any]):
            send_json({"type": "progress", "data": progress_data})

        provider = registry.get_provider(url)
        result = provider.download(options, progress_hook=progress_callback)
        
        send_json({
            "type": "complete",
            "success": True,
            "data": result
        })
    except ProviderError as pe:
        send_json({"type": "error", "success": False, "error": pe.message, "code": pe.code})
    except Exception as e:
        send_json({"type": "error", "success": False, "error": f"Erro no download: {str(e)}", "code": "DOWNLOAD_ERROR"})


def handle_capabilities() -> None:
    try:
        send_json({"type": "capabilities", "success": True, "data": hardware_capabilities()})
    except Exception as e:
        send_json({"type": "error", "success": False,
                   "error": f"Não foi possível detectar a aceleração de vídeo: {str(e)}",
                   "code": "CAPABILITIES_ERROR"})

def main():
    parser = argparse.ArgumentParser(description="Noctube Backend Engine")
    parser.add_argument("command", choices=["info", "download", "ping", "capabilities"], help="Command to execute")
    parser.add_argument("--url", type=str, help="Video URL for info")
    parser.add_argument("--browser", type=str, default="", help="Browser for cookies (e.g. chrome, edge, firefox)")
    parser.add_argument("--cookie-file", type=str, default="", help="Path to cookies.txt file")
    parser.add_argument("--payload", type=str, default="", help="JSON payload string or '-' for stdin")
    parser.add_argument("--payload-b64", type=str, default="", help="Base64 encoded JSON payload")

    args = parser.parse_args()

    if args.command == "ping":
        send_json({"type": "pong", "status": "ok"})
    elif args.command == "capabilities":
        handle_capabilities()
    elif args.command == "info":
        if args.payload_b64:
            try:
                decoded = base64.b64decode(args.payload_b64).decode('utf-8')
                data = json.loads(decoded)
                handle_info(
                    data.get("url", ""),
                    data.get("browser", ""),
                    data.get("cookie_file") or data.get("cookieFile") or ""
                )
            except Exception as e:
                send_json({"type": "error", "success": False, "error": f"Base64 inválido: {str(e)}", "code": "PAYLOAD_ERROR"})
        else:
            handle_info(args.url or "", args.browser, args.cookie_file)
    elif args.command == "download":
        if args.payload_b64:
            try:
                decoded = base64.b64decode(args.payload_b64).decode('utf-8')
                handle_download(decoded)
            except Exception as e:
                send_json({"type": "error", "success": False, "error": f"Base64 inválido: {str(e)}", "code": "PAYLOAD_ERROR"})
        else:
            handle_download(args.payload)

if __name__ == "__main__":
    main()
