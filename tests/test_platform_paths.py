"""Caminhos por plataforma: Windows usa .exe, Linux não."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.utils import ffmpeg_helper
from backend.utils.hardware import hardware_candidates


class TestPlatformPaths(unittest.TestCase):
    def test_ffmpeg_name_matches_platform(self):
        expected = "ffmpeg.exe" if os.name == "nt" else "ffmpeg"
        self.assertEqual(ffmpeg_helper.FFMPEG_NAME, expected)
        self.assertEqual(ffmpeg_helper.IS_WINDOWS, os.name == "nt")

    def test_amd_uses_amf_on_windows_and_vaapi_on_linux(self):
        win = hardware_candidates('h264', 'nt', vaapi_available=False)
        self.assertIn(('amd', 'h264_amf', 'amf'), win)
        linux = hardware_candidates('h264', 'posix', vaapi_available=True)
        self.assertIn(('amd', 'h264_vaapi', 'vaapi'), linux)
        self.assertNotIn('amf', [c[2] for c in linux])

    def test_no_vaapi_without_device(self):
        linux = hardware_candidates('h265', 'posix', vaapi_available=False)
        self.assertNotIn('vaapi', [c[2] for c in linux])

    def test_get_ffmpeg_path_returns_string(self):
        self.assertIsInstance(ffmpeg_helper.get_ffmpeg_path(), str)


if __name__ == "__main__":
    unittest.main()
