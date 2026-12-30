import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { resolveBackendCommand } = require('../electron/backendCommand.cjs');

const existsIn = paths => candidate => paths.includes(candidate);

test('packaged Linux runs resources/backend/main.py on system python3, never inside app.asar', () => {
  const resolved = resolveBackendCommand({
    isPackaged: true,
    platform: 'linux',
    resourcesPath: '/tmp/.mount_Noctube/resources',
    appDir: '/tmp/.mount_Noctube/resources/app.asar',
    existsSync: existsIn([
      '/tmp/.mount_Noctube/resources/backend/main.py',
      '/tmp/.mount_Noctube/resources/backend/vendor',
    ]),
  });
  assert.equal(resolved.command, 'python3');
  assert.deepEqual(resolved.argsPrefix, ['/tmp/.mount_Noctube/resources/backend/main.py']);
  assert.equal(resolved.env.PYTHONPATH, '/tmp/.mount_Noctube/resources/backend/vendor');
  assert.ok(!resolved.argsPrefix[0].includes('app.asar'));
});

test('packaged Linux without vendor still stays outside the asar', () => {
  const resolved = resolveBackendCommand({
    isPackaged: true,
    platform: 'linux',
    resourcesPath: '/opt/Noctube/resources',
    appDir: '/opt/Noctube/resources/app.asar',
    existsSync: () => false,
  });
  assert.equal(resolved.command, 'python3');
  assert.deepEqual(resolved.argsPrefix, ['/opt/Noctube/resources/backend/main.py']);
  assert.deepEqual(resolved.env, {});
});

test('packaged Windows prefers the embedded backend_runtime', () => {
  const resolved = resolveBackendCommand({
    isPackaged: true,
    platform: 'win32',
    resourcesPath: 'C:\\Noctube\\resources',
    appDir: 'C:\\Noctube\\resources\\app.asar',
    existsSync: existsIn([
      'C:\\Noctube\\resources\\backend_runtime\\python.exe',
      'C:\\Noctube\\resources\\backend_runtime\\backend\\main.py',
    ]),
  });
  assert.equal(resolved.command, 'C:\\Noctube\\resources\\backend_runtime\\python.exe');
  assert.deepEqual(resolved.argsPrefix, ['C:\\Noctube\\resources\\backend_runtime\\backend\\main.py']);
});

test('development uses the project .venv', () => {
  const resolved = resolveBackendCommand({
    isPackaged: false,
    platform: 'linux',
    resourcesPath: '',
    appDir: '/home/diego/noctube',
    existsSync: existsIn(['/home/diego/noctube/.venv/bin/python']),
  });
  assert.equal(resolved.command, '/home/diego/noctube/.venv/bin/python');
  assert.deepEqual(resolved.argsPrefix, ['/home/diego/noctube/backend/main.py']);
});
