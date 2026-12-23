import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


class VersioningTests(unittest.TestCase):
    def test_artifact_names_use_package_version(self):
        package = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))
        self.assertEqual(package['build']['portable']['artifactName'], '${productName} ${version}.${ext}')
        self.assertEqual(package['build']['nsis']['artifactName'], '${productName} Setup ${version}.${ext}')
        self.assertIn('electron-builder --win nsis', package['scripts']['dist'])
        self.assertIn('npm run prepare:nsis', package['scripts']['dist'])
        self.assertIn('electron-builder --win portable', package['scripts']['dist:portable'])

    def test_windows_identity_assets_exist_and_are_configured(self):
        package = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))
        self.assertEqual(package['build']['win']['icon'], 'build-assets/icon.ico')
        self.assertEqual(package['build']['nsis']['installerIcon'], 'build-assets/icon.ico')
        self.assertEqual(package['build']['nsis']['uninstallerIcon'], 'build-assets/icon.ico')
        self.assertTrue((ROOT / 'build-assets' / 'icon.ico').is_file())
        self.assertTrue((ROOT / 'build-assets' / 'icon.png').is_file())

    def test_nsis_preparation_avoids_executing_unsigned_temporary_installer(self):
        result = subprocess.run(
            ['node', str(ROOT / 'scripts' / 'prepare-nsis.cjs')],
            cwd=ROOT, check=True, capture_output=True, text=True,
        )
        target = ROOT / 'node_modules' / 'app-builder-lib' / 'out' / 'targets' / 'nsis' / 'NsisTarget.js'
        self.assertIn('YT_DOWNLOADER_WINDOWS_UNINSTALLER_EXTRACTION', target.read_text(encoding='utf-8'))
        self.assertTrue(result.stdout.strip())

    def test_changelog_adds_each_version_once_with_newest_first(self):
        with tempfile.TemporaryDirectory() as directory:
            changelog = Path(directory) / 'CHANGELOG.md'
            env = {**os.environ, 'CHANGELOG_PATH': str(changelog)}
            command = ['node', str(ROOT / 'scripts' / 'update-changelog.cjs')]
            subprocess.run([*command, '1.0.0'], check=True, env=env, capture_output=True, text=True)
            subprocess.run([*command, '1.0.1'], check=True, env=env, capture_output=True, text=True)
            subprocess.run([*command, '1.0.1'], check=True, env=env, capture_output=True, text=True)
            content = changelog.read_text(encoding='utf-8')
            self.assertEqual(content.count('## 1.0.1 - '), 1)
            self.assertEqual(content.count('## 1.0.0 - '), 1)
            self.assertLess(content.index('## 1.0.1 - '), content.index('## 1.0.0 - '))

    def test_build_uses_no_tag_version_and_delays_git_release_until_success(self):
        script = (ROOT / 'build.bat').read_text(encoding='utf-8')
        self.assertIn('npm.cmd version %VERSION_TYPE% --no-git-tag-version', script)
        self.assertLess(script.index('call npm.cmd run %BUILD_SCRIPT%'), script.index(':create_git_release'))
        self.assertIn('set "BUILD_SCRIPT=dist"', script)
        self.assertIn('set "BUILD_SCRIPT=dist:portable"', script)
        self.assertIn('YT Downloader Setup %NEW_VERSION%.exe', script)
        self.assertIn('git status --porcelain | findstr .', script)
        self.assertIn('if %ERRORLEVEL% neq 0 goto :erro_input', script)


if __name__ == '__main__':
    unittest.main()
