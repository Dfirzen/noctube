import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch, MagicMock

import yt_dlp
from backend.providers.youtube import (YouTubeProvider, OutputVideoPP, validate_options,
                                       available_ffmpeg_encoders, select_hardware_encoder,
                                       hardware_capabilities)
from backend.providers.base import DownloadOptions, ProviderError, CookiesBrowserError
from backend.utils.ffmpeg_helper import get_ffmpeg_path


class DownloadTests(unittest.TestCase):
    def test_default_does_not_read_browser_or_cookie_file(self):
        opts = YouTubeProvider()._get_base_ydl_opts()
        self.assertNotIn('cookiefile', opts)
        self.assertNotIn('cookiesfrombrowser', opts)
        self.assertTrue(opts['js_runtimes'])
        self.assertNotIn('nocheckcertificate', opts)

    def test_missing_explicit_cookie_file_is_not_silently_ignored(self):
        with self.assertRaises(CookiesBrowserError):
            YouTubeProvider()._get_base_ydl_opts(cookie_file='Z:/missing/cookies.txt')

    def test_explicit_cookie_file_takes_precedence(self):
        with tempfile.NamedTemporaryFile() as file:
            opts = YouTubeProvider()._get_base_ydl_opts(browser='chrome', cookie_file=file.name)
            self.assertEqual(opts['cookiefile'], file.name)
            self.assertNotIn('cookiesfrombrowser', opts)

    def test_incompatible_webm_rejected(self):
        with self.assertRaises(ProviderError):
            validate_options(DownloadOptions('url', '.', 'video', video_format='webm', video_codec='h264'))

    def test_resolution_is_not_silently_downgraded(self):
        with tempfile.TemporaryDirectory() as directory, patch('backend.providers.youtube.yt_dlp.YoutubeDL') as cls:
            ydl = cls.return_value.__enter__.return_value
            ydl.extract_info.side_effect = Exception('Requested format is not available')
            with self.assertRaises(ProviderError) as error:
                YouTubeProvider().download(DownloadOptions('url', directory, 'video', quality_height=1080))
            self.assertEqual(error.exception.code, 'FORMAT_UNAVAILABLE')
            selector = cls.call_args.args[0]['format']
            self.assertIn('[height=1080]', selector)
            self.assertNotIn('height<=', selector)
            self.assertEqual(ydl.extract_info.call_count, 1)

    def test_reports_real_final_path(self):
        with tempfile.TemporaryDirectory() as directory, patch('backend.providers.youtube.yt_dlp.YoutubeDL') as cls:
            final = Path(directory) / 'real-output.m4a'
            final.touch()
            def extract(*args, **kwargs):
                cls.call_args.args[0]['post_hooks'][0](str(final))
                return {'title': 'test'}
            cls.return_value.__enter__.return_value.extract_info.side_effect = extract
            result = YouTubeProvider().download(DownloadOptions('url', directory, 'audio', audio_format='aac'))
            self.assertEqual(Path(result['file_path']).resolve(), final.resolve())

    def test_no_final_file_is_an_error(self):
        with tempfile.TemporaryDirectory() as directory, patch('backend.providers.youtube.yt_dlp.YoutubeDL') as cls:
            cls.return_value.__enter__.return_value.extract_info.return_value = {'title': 'test'}
            with self.assertRaises(ProviderError) as error:
                YouTubeProvider().download(DownloadOptions('url', directory, 'audio'))
            self.assertEqual(error.exception.code, 'OUTPUT_MISSING')

    def test_only_images_is_not_a_success(self):
        with patch('backend.providers.youtube.yt_dlp.YoutubeDL') as cls:
            cls.return_value.__enter__.return_value.extract_info.return_value = {'formats': [{'vcodec': 'none', 'acodec': 'none'}]}
            with self.assertRaises(ProviderError) as error:
                YouTubeProvider().get_info('url')
            self.assertEqual(error.exception.code, 'NO_MEDIA_FORMATS')

    def test_conversion_failure_keeps_source(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'source.mp4'
            source.write_bytes(b'original')
            opts = DownloadOptions('url', directory, 'video', video_codec='h264', audio_codec_in_video='aac')
            with yt_dlp.YoutubeDL({'quiet': True}) as ydl:
                pp = OutputVideoPP(ydl, opts)
                with patch.object(pp, 'run_ffmpeg', side_effect=RuntimeError('failed')):
                    with self.assertRaises(RuntimeError):
                        pp.run({'filepath': str(source), 'ext': 'mp4'})
            self.assertEqual(source.read_bytes(), b'original')

    def test_matching_explicit_streams_use_copy_without_transcode_options(self):
        opts = DownloadOptions('url', '.', 'video', video_codec='h264', audio_codec_in_video='aac')
        stream = {'video_codec': 'h264', 'audio_codec': 'aac', 'pixel_format': 'yuv420p',
                  'width': 1920, 'height': 1080, 'fps': 30.0}
        with yt_dlp.YoutubeDL({'quiet': True}) as ydl:
            args, strategy, hardware = OutputVideoPP(ydl, opts)._conversion_args(stream)
        self.assertEqual(strategy, 'copy')
        self.assertFalse(hardware)
        self.assertIn(['-c:v', 'copy'], [args[index:index + 2] for index in range(len(args) - 1)])
        self.assertIn(['-c:a', 'copy'], [args[index:index + 2] for index in range(len(args) - 1)])
        self.assertNotIn('-vf', args)
        self.assertNotIn('-r', args)
        self.assertNotIn('-crf', args)

    def test_matching_h264_above_profile_fps_is_transcoded(self):
        opts = DownloadOptions('url', '.', 'video', video_codec='h264', video_fps='30',
                               video_profile='compatibility', audio_codec_in_video='aac')
        stream = {'video_codec': 'h264', 'audio_codec': 'aac', 'pixel_format': 'yuv420p',
                  'width': 1920, 'height': 1080, 'fps': 60.0}
        with yt_dlp.YoutubeDL({'quiet': True}) as ydl, \
                patch('backend.providers.youtube.select_hardware_encoder', return_value=(None, None)):
            args, strategy, hardware = OutputVideoPP(ydl, opts)._conversion_args(stream)
        self.assertEqual(strategy, 'cpu')
        self.assertFalse(hardware)
        self.assertIn('libx264', args)
        self.assertIn('-vf', args)
        self.assertIn('-r', args)
        self.assertIn(['-c:a', 'copy'], [args[index:index + 2] for index in range(len(args) - 1)])

    def test_custom_h264_4k_60fps_can_use_stream_copy(self):
        opts = DownloadOptions('url', '.', 'video', quality_height=2160, video_codec='h264',
                               video_fps='60', video_profile='custom', audio_codec_in_video='aac')
        stream = {'video_codec': 'h264', 'audio_codec': 'aac', 'pixel_format': 'yuv420p',
                  'width': 3840, 'height': 2160, 'fps': 59.94}
        with yt_dlp.YoutubeDL({'quiet': True}) as ydl:
            args, strategy, hardware = OutputVideoPP(ydl, opts)._conversion_args(stream)
        self.assertEqual(strategy, 'copy')
        self.assertFalse(hardware)
        self.assertIn(['-c:v', 'copy'], [args[index:index + 2] for index in range(len(args) - 1)])
        self.assertNotIn('-r', args)

    def test_custom_fps_is_forced_when_source_fps_differs(self):
        opts = DownloadOptions('url', '.', 'video', video_codec='h264', video_fps='60',
                               video_profile='custom', audio_codec_in_video='aac')
        stream = {'video_codec': 'h264', 'audio_codec': 'aac', 'pixel_format': 'yuv420p',
                  'width': 1920, 'height': 1080, 'fps': 30.0}
        with yt_dlp.YoutubeDL({'quiet': True}) as ydl, \
                patch('backend.providers.youtube.select_hardware_encoder', return_value=(None, None)):
            args, strategy, _ = OutputVideoPP(ydl, opts)._conversion_args(stream)
        self.assertEqual(strategy, 'cpu')
        self.assertIn('libx264', args)
        self.assertIn(['-r', '60'], [args[index:index + 2] for index in range(len(args) - 1)])

    def test_original_codec_is_preserved_when_only_fps_changes(self):
        opts = DownloadOptions('url', '.', 'video', video_codec='auto', video_fps='60',
                               video_profile='custom', audio_codec_in_video='auto')
        stream = {'video_codec': 'vp9', 'audio_codec': 'opus', 'pixel_format': 'yuv420p',
                  'width': 1920, 'height': 1080, 'fps': 30.0}
        with yt_dlp.YoutubeDL({'quiet': True}) as ydl:
            args, strategy, _ = OutputVideoPP(ydl, opts)._conversion_args(stream)
        self.assertEqual(strategy, 'cpu')
        self.assertIn('libvpx-vp9', args)
        self.assertIn(['-r', '60'], [args[index:index + 2] for index in range(len(args) - 1)])

    def test_only_mismatched_audio_is_transcoded(self):
        opts = DownloadOptions('url', '.', 'video', video_codec='h264', audio_codec_in_video='aac')
        stream = {'video_codec': 'h264', 'audio_codec': 'opus', 'pixel_format': 'yuv420p',
                  'width': 1280, 'height': 720, 'fps': 30.0}
        with yt_dlp.YoutubeDL({'quiet': True}) as ydl:
            args, strategy, hardware = OutputVideoPP(ydl, opts)._conversion_args(stream)
        self.assertEqual(strategy, 'copy')
        self.assertFalse(hardware)
        self.assertIn(['-c:v', 'copy'], [args[index:index + 2] for index in range(len(args) - 1)])
        self.assertIn(['-c:a', 'aac'], [args[index:index + 2] for index in range(len(args) - 1)])

    def test_custom_h264_60fps_with_flac_keeps_video_and_converts_audio(self):
        opts = DownloadOptions('url', '.', 'video', video_format='mkv', video_codec='h264',
                               video_fps='60', video_profile='custom', audio_codec_in_video='flac')
        stream = {'video_codec': 'h264', 'audio_codec': 'opus', 'pixel_format': 'yuv420p',
                  'width': 3840, 'height': 2160, 'fps': 60.0}
        with yt_dlp.YoutubeDL({'quiet': True}) as ydl:
            args, strategy, hardware = OutputVideoPP(ydl, opts)._conversion_args(stream)
        self.assertEqual(strategy, 'copy')
        self.assertFalse(hardware)
        self.assertIn(['-c:v', 'copy'], [args[index:index + 2] for index in range(len(args) - 1)])
        self.assertIn(['-c:a', 'flac'], [args[index:index + 2] for index in range(len(args) - 1)])
        self.assertNotIn('-b:a', args)

    def test_hardware_encoder_requires_matching_gpu_and_ffmpeg_support(self):
        # AMF is the Windows AMD path; on Linux AMD uses VAAPI instead.
        with patch('backend.providers.youtube.os.name', 'nt'), \
                patch('backend.providers.youtube.detected_gpu_vendors', return_value=frozenset({'amd'})), \
                patch('backend.providers.youtube.available_ffmpeg_encoders',
                      return_value=frozenset({'h264_amf', 'hevc_amf', 'h264_nvenc'})):
            self.assertEqual(select_hardware_encoder('h264', 'ffmpeg'), ('h264_amf', 'amf'))
            self.assertEqual(select_hardware_encoder('h265', 'ffmpeg'), ('hevc_amf', 'amf'))
            self.assertEqual(select_hardware_encoder('vp9', 'ffmpeg'), (None, None))

    def test_hardware_capabilities_reports_best_available_strategy(self):
        with patch('backend.providers.youtube.select_hardware_encoder',
                   side_effect=[('h264_nvenc', 'nvenc'), ('hevc_nvenc', 'nvenc')]), \
                patch('backend.providers.youtube.detected_gpu_vendors', return_value=frozenset({'nvidia'})):
            capabilities = hardware_capabilities('ffmpeg')
        self.assertEqual(capabilities['strategy'], 'nvenc')
        self.assertEqual(capabilities['label'], 'NVIDIA NVENC')
        self.assertTrue(capabilities['hardware_accelerated'])
        self.assertEqual(capabilities['video_encoders']['h264'], 'h264_nvenc')

    def test_available_encoder_detection_is_cached(self):
        available_ffmpeg_encoders.cache_clear()
        completed = MagicMock(stdout=' V..... h264_amf AMD AMF H.264 Encoder\n', stderr='')
        try:
            with patch('backend.providers.youtube.subprocess.run', return_value=completed) as run:
                first = available_ffmpeg_encoders('cached-ffmpeg')
                second = available_ffmpeg_encoders('cached-ffmpeg')
            self.assertEqual(first, second)
            self.assertIn('h264_amf', first)
            run.assert_called_once()
        finally:
            available_ffmpeg_encoders.cache_clear()

    def test_hardware_failure_retries_with_cpu(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'source.mkv'
            source.write_bytes(b'original')
            opts = DownloadOptions('url', directory, 'video', video_codec='h264', audio_codec_in_video='aac')
            stream = {'video_codec': 'vp9', 'audio_codec': 'aac', 'pixel_format': 'yuv420p',
                      'width': 1920, 'height': 1080, 'fps': 30.0}
            calls = []
            progress = []

            def run_ffmpeg(_source, target, args):
                calls.append(args)
                if len(calls) == 1:
                    raise RuntimeError('hardware unavailable')
                Path(target).write_bytes(b'converted')

            with yt_dlp.YoutubeDL({'quiet': True}) as ydl:
                pp = OutputVideoPP(ydl, opts, progress_hook=progress.append)
                with patch.object(pp, '_probe_streams', return_value=stream), \
                        patch.object(pp, 'run_ffmpeg', side_effect=run_ffmpeg), \
                        patch('backend.providers.youtube.select_hardware_encoder',
                              return_value=('h264_amf', 'amf')):
                    _, result = pp.run({'filepath': str(source), 'ext': 'mkv'})
            self.assertEqual(len(calls), 2)
            self.assertIn('h264_amf', calls[0])
            self.assertIn('libx264', calls[1])
            self.assertEqual([event['conversion_strategy'] for event in progress], ['amf', 'cpu'])
            self.assertTrue(progress[-1]['fallback'])
            self.assertEqual(Path(result['filepath']).read_bytes(), b'converted')

    def test_download_prefers_requested_source_codecs(self):
        with tempfile.TemporaryDirectory() as directory, patch('backend.providers.youtube.yt_dlp.YoutubeDL') as cls:
            cls.return_value.__enter__.return_value.extract_info.side_effect = Exception('Requested format is not available')
            options = DownloadOptions('url', directory, 'video', video_codec='h264', audio_codec_in_video='aac',
                                      quality_height=1080)
            with self.assertRaises(ProviderError):
                YouTubeProvider().download(options)
            selector = cls.call_args.args[0]['format']
            self.assertTrue(selector.startswith(
                'bestvideo[height=1080][vcodec^=avc1]+bestaudio[acodec^=mp4a]'))

    def test_download_prefers_requested_custom_fps(self):
        with tempfile.TemporaryDirectory() as directory, patch('backend.providers.youtube.yt_dlp.YoutubeDL') as cls:
            cls.return_value.__enter__.return_value.extract_info.side_effect = Exception('Requested format is not available')
            options = DownloadOptions('url', directory, 'video', video_codec='h264', video_fps='60',
                                      video_profile='custom', audio_codec_in_video='aac', quality_height=2160)
            with self.assertRaises(ProviderError):
                YouTubeProvider().download(options)
            selector = cls.call_args.args[0]['format']
            self.assertTrue(selector.startswith(
                'bestvideo[height=2160][vcodec^=avc1][fps>=59][fps<=61]+bestaudio[acodec^=mp4a]'))

    def test_compatibility_preset_uses_upper_resolution_and_fps_limits(self):
        with tempfile.TemporaryDirectory() as directory, patch('backend.providers.youtube.yt_dlp.YoutubeDL') as cls:
            cls.return_value.__enter__.return_value.extract_info.side_effect = Exception('Requested format is not available')
            options = DownloadOptions('url', directory, 'video', quality_height=1080, video_codec='h264',
                                      video_fps='30', video_profile='compatibility', audio_codec_in_video='aac')
            with self.assertRaises(ProviderError):
                YouTubeProvider().download(options)
            selector = cls.call_args.args[0]['format']
            # Compatibility prefers copyable H.264/AAC streams at <=1080p
            # so the final step can be a stream copy, not a transcode.
            self.assertTrue(selector.startswith('bestvideo[height<=1080][vcodec^=avc1]+bestaudio[acodec^=mp4a]'))
            self.assertNotIn('[fps<=30]', selector)

    def test_real_ffmpeg_converts_combined_source(self):
        ffmpeg = get_ffmpeg_path()
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'source.webm'
            subprocess.run([ffmpeg, '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=160x144:rate=60', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '0.5', '-c:v', 'libvpx-vp9', '-c:a', 'libopus', str(source)], check=True, capture_output=True)
            for container, video, audio in [('mp4', 'h264', 'aac'), ('mkv', 'h265', 'flac'), ('webm', 'vp9', 'opus'), ('mp4', 'av1', 'aac')]:
                with self.subTest(container=container, video=video, audio=audio):
                    opts = DownloadOptions('url', directory, 'video', video_format=container, video_codec=video,
                                           video_fps='30' if video == 'h264' else 'original',
                                           audio_codec_in_video=audio)
                    conversion_progress = []
                    with yt_dlp.YoutubeDL({'quiet': True, 'ffmpeg_location': str(Path(ffmpeg).parent)}) as ydl:
                        # Separate copies prevent same-container conversion from changing the fixture.
                        copy = Path(directory) / f'{video}-source.webm'
                        copy.write_bytes(source.read_bytes())
                        _, result = OutputVideoPP(ydl, opts, progress_hook=conversion_progress.append).run(
                            {'filepath': str(copy), 'ext': 'webm', 'duration': 0.5})
                    output = result['filepath']
                    self.assertTrue(Path(output).is_file())
                    self.assertTrue(output.endswith('.' + container))
                    decoded = subprocess.run([ffmpeg, '-hide_banner', '-i', output, '-map', '0:v:0', '-map', '0:a:0', '-f', 'null', '-'], capture_output=True, text=True)
                    self.assertEqual(decoded.returncode, 0, decoded.stderr)
                    self.assertIn({'h264': 'Video: h264', 'h265': 'Video: hevc', 'vp9': 'Video: vp9', 'av1': 'Video: av1'}[video], decoded.stderr)
                    self.assertIn('Audio: ' + audio, decoded.stderr)
                    conversion_events = [event for event in conversion_progress if event.get('phase') == 'conversion']
                    self.assertTrue(conversion_events)
                    self.assertEqual(conversion_events[0]['conversion_percent'], 0)
                    self.assertEqual(conversion_events[-1]['conversion_percent'], 100)
                    if video == 'h264':
                        self.assertIn('yuv420p', decoded.stderr)
                        self.assertIn('30 fps', decoded.stderr)

    def _vaapi_args(self, stream, **overrides):
        opts = DownloadOptions('url', '.', 'video', video_codec='h264',
                               audio_codec_in_video='aac', **overrides)
        with yt_dlp.YoutubeDL({'quiet': True}) as ydl, \
                patch('backend.providers.youtube.select_hardware_encoder',
                      return_value=('h264_vaapi', 'vaapi')):
            return OutputVideoPP(ydl, opts)._conversion_args(stream)

    def test_vaapi_8bit_source_skips_vpp_filter(self):
        # Decoded NV12 surfaces go straight to the encoder: no VPP pass.
        stream = {'video_codec': 'vp9', 'audio_codec': 'aac', 'pixel_format': 'yuv420p',
                  'width': 3840, 'height': 2160, 'fps': 60.0}
        args, strategy, hardware = self._vaapi_args(stream, video_fps='60')
        self.assertEqual(strategy, 'vaapi')
        self.assertTrue(hardware)
        self.assertIn('h264_vaapi', args)
        self.assertNotIn('-vf', args)
        # Matching fps must not force CFR bookkeeping with -r.
        self.assertNotIn('-r', args)
        pairs = [args[i:i + 2] for i in range(len(args) - 1)]
        self.assertIn(['-async_depth', '4'], pairs)
        self.assertIn(['-bf', '0'], pairs)
        self.assertIn(['-qp', '20'], pairs)

    def test_vaapi_hdr_10bit_uses_fast_format_conversion(self):
        # HDR 10-bit -> H.264 8-bit needs one VPP format pass, in fast
        # mode (the default HQ scaler was pure overhead at same size).
        stream = {'video_codec': 'av1', 'audio_codec': 'aac',
                  'pixel_format': 'yuv420p10le', 'hdr': True,
                  'width': 3840, 'height': 2160, 'fps': 60.0}
        args, strategy, _ = self._vaapi_args(stream, video_fps='60')
        self.assertEqual(strategy, 'vaapi')
        self.assertIn('scale_vaapi=format=nv12:mode=fast', args)

    def test_vaapi_command_pins_hwaccel_device_and_surface_pool(self):
        with yt_dlp.YoutubeDL({'quiet': True}) as ydl:
            pp = OutputVideoPP(ydl, DownloadOptions('url', '.', 'video'))
            cmd = pp._ffmpeg_command('in.mkv', 'out.mp4',
                                     ['-c:v', 'h264_vaapi', '-qp', '20'])
            pairs = [cmd[i:i + 2] for i in range(len(cmd) - 1)]
            self.assertIn(['-hwaccel', 'vaapi'], pairs)
            self.assertIn(['-hwaccel_device', '/dev/dri/renderD128'], pairs)
            self.assertIn(['-hwaccel_output_format', 'vaapi'], pairs)
            self.assertIn(['-extra_hw_frames', '16'], pairs)
            # Device args come before -i; faststart only for MP4.
            self.assertLess(cmd.index('-hwaccel'), cmd.index('-i'))
            self.assertIn('+faststart', cmd)
            mkv_cmd = pp._ffmpeg_command('in.mkv', 'out.mkv', ['-c:v', 'copy'])
            self.assertNotIn('-hwaccel', mkv_cmd)
            self.assertNotIn('+faststart', mkv_cmd)


if __name__ == '__main__':
    unittest.main()
