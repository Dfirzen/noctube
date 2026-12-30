import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  parseVersion, isNewer, isTrustedAssetUrl, pickAsset, parseRelease,
  shouldCheck, decideBanner, fetchLatest, CHECK_INTERVAL_MS, DISMISS_MS,
} = require('../electron/updateChecker.cjs');

const asset = (name, size = 1000) => ({
  name,
  size,
  browser_download_url:
    `https://github.com/Dfirzen/noctube/releases/download/v2.2.0/${name}`,
});

test('parseVersion e isNewer comparam número a número', () => {
  assert.deepEqual(parseVersion('v2.2.0'), [2, 2, 0]);
  assert.deepEqual(parseVersion('2.10'), [2, 10]);
  assert.equal(parseVersion('banana'), null);
  assert.equal(parseVersion(''), null);
  assert.ok(isNewer('2.2.0', '2.1.0'));
  assert.ok(isNewer('2.10.0', '2.9.9'));
  assert.ok(!isNewer('2.1.0', '2.1.0'));
  assert.ok(!isNewer('2.0.9', '2.1.0'));
  assert.ok(!isNewer('banana', '2.1.0'));
});

test('só asset da release oficial do repo é confiável', () => {
  assert.ok(isTrustedAssetUrl(
    'https://github.com/Dfirzen/noctube/releases/download/v2.2.0/Noctube-2.2.0-x86_64.AppImage'));
  assert.ok(!isTrustedAssetUrl(
    'https://github.com/Outro/noctube/releases/download/v2.2.0/Noctube.AppImage'));
  assert.ok(!isTrustedAssetUrl(
    'http://github.com/Dfirzen/noctube/releases/download/v2.2.0/Noctube.AppImage'));
  assert.ok(!isTrustedAssetUrl('https://exemplo.com/Noctube.AppImage'));
  assert.ok(!isTrustedAssetUrl('não é url'));
});

test('pickAsset escolhe AppImage no Linux e instalador no Windows', () => {
  const assets = [
    asset('Noctube-2.2.0-x64.tar.gz'),
    asset('Noctube-2.2.0-x86_64.AppImage'),
    asset('Noctube Setup 2.2.0.exe'),
    asset('Noctube 2.2.0.exe'),
  ];
  assert.equal(pickAsset(assets, 'linux').name, 'Noctube-2.2.0-x86_64.AppImage');
  assert.equal(pickAsset(assets, 'win32').name, 'Noctube Setup 2.2.0.exe');
  assert.equal(pickAsset([asset('Noctube-2.2.0-x64.tar.gz')], 'linux'), null);
  assert.equal(pickAsset([], 'linux'), null);
  assert.equal(pickAsset(null, 'linux'), null);
  // Asset de outro repo nunca é escolhido, mesmo com o nome certo.
  const foreign = [{
    name: 'Noctube-2.2.0-x86_64.AppImage',
    browser_download_url:
      'https://github.com/Outro/noctube/releases/download/v2.2.0/Noctube-2.2.0-x86_64.AppImage',
  }];
  assert.equal(pickAsset(foreign, 'linux'), null);
});

test('parseRelease monta o info ou devolve null', () => {
  const json = { tag_name: 'v2.2.0', assets: [asset('Noctube-2.2.0-x86_64.AppImage', 123)] };
  assert.deepEqual(parseRelease(json, 'linux'), {
    tag: 'v2.2.0',
    version: '2.2.0',
    assetName: 'Noctube-2.2.0-x86_64.AppImage',
    assetUrl: 'https://github.com/Dfirzen/noctube/releases/download/v2.2.0/Noctube-2.2.0-x86_64.AppImage',
    assetSize: 123,
  });
  assert.equal(parseRelease({ tag_name: 'v2.2.0', assets: [] }, 'linux'), null);
  assert.equal(parseRelease({ tag_name: 'banana', assets: json.assets }, 'linux'), null);
  assert.equal(parseRelease(null, 'linux'), null);
});

test('shouldCheck respeita o intervalo de 1x por dia', () => {
  const now = 1_000_000_000_000;
  assert.ok(shouldCheck(0, now));
  assert.ok(!shouldCheck(now - CHECK_INTERVAL_MS + 1, now));
  assert.ok(shouldCheck(now - CHECK_INTERVAL_MS, now));
});

test('decideBanner: nova versão aparece, adiada some, mais nova volta', () => {
  const now = 1_000_000_000_000;
  const pending = { tag: 'v2.2.0', version: '2.2.0' };
  assert.equal(decideBanner({ pending, installed: '2.1.0', now }), pending);
  assert.equal(decideBanner({ pending, installed: '2.2.0', now }), null);
  assert.equal(decideBanner({ pending: null, installed: '2.1.0', now }), null);
  // "Depois": escondida por 3 dias...
  assert.equal(decideBanner({
    pending, installed: '2.1.0',
    dismissedTag: 'v2.2.0', dismissedUntilMs: now + DISMISS_MS, now,
  }), null);
  // ...mas volta quando o prazo passa...
  assert.equal(decideBanner({
    pending, installed: '2.1.0',
    dismissedTag: 'v2.2.0', dismissedUntilMs: now - 1, now,
  }), pending);
  // ...e uma versão ainda mais nova aparece na hora.
  const newer = { tag: 'v2.3.0', version: '2.3.0' };
  assert.equal(decideBanner({
    pending: newer, installed: '2.1.0',
    dismissedTag: 'v2.2.0', dismissedUntilMs: now + DISMISS_MS, now,
  }), newer);
});

test('fetchLatest devolve null em falha (repo privado, sem internet)', async () => {
  const notFound = async () => { throw new Error('HTTP 404'); };
  assert.equal(await fetchLatest('linux', notFound), null);
  const ok = async () => ({
    tag_name: 'v2.2.0',
    assets: [asset('Noctube-2.2.0-x86_64.AppImage')],
  });
  assert.equal((await fetchLatest('linux', ok)).version, '2.2.0');
});
