"""Caminhos por plataforma: Windows usa .exe, Linux não."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.utils import ffmpeg_helper


class TestPlatformPaths(unittest.TestCase):
    def test_ffmpeg_name_matches_platform(self):
        expected = "ffmpeg.exe" if os.name == "nt" else "ffmpeg"
        self.assertEqual(ffmpeg_helper.FFMPEG_NAME, expected)
        self.assertEqual(ffmpeg_helper.IS_WINDOWS, os.name == "nt")

    def test_get_ffmpeg_path_returns_string(self):
        self.assertIsInstance(ffmpeg_helper.get_ffmpeg_path(), str)


if __name__ == "__main__":
    unittest.main()
