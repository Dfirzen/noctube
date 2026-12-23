import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MEDIA, COMPATIBILITY_PRESET, STORAGE_KEY, readPreferences, normalizeMedia, mediaError, authPayload, qualityNotice, mediaSummary } from '../src/preferences.js';
test('fresh and legacy installs start without browser cookies', () => {
  globalThis.localStorage = { getItem: key => key === 'ytdownloader_browser' ? 'chrome' : null };
  assert.equal(readPreferences().auth.mode, 'none');
  assert.deepEqual(authPayload(readPreferences().auth), { browser: null, cookie_file: null });
});
test('persisted JSON restores media and destination', () => {
  const saved = { media: { ...DEFAULT_MEDIA, mode: 'audio', audio_format: 'flac' }, auth: { mode: 'none' }, directory: 'D:/Videos' };
  globalThis.localStorage = { getItem: key => key === STORAGE_KEY ? JSON.stringify(saved) : null };
  assert.equal(readPreferences().media.audio_format, 'flac');
  assert.equal(readPreferences().directory, 'D:/Videos');
});
test('broken preferences recover safely', () => {
  globalThis.localStorage = { getItem: () => '{broken' };
  assert.deepEqual(readPreferences().media, DEFAULT_MEDIA);
  assert.deepEqual(normalizeMedia({ video_codec: 'invalid' }), DEFAULT_MEDIA);
});
test('unavailable resolution requires a deliberate choice without changing preference', () => {
  const media = { ...DEFAULT_MEDIA, video_profile: 'custom' };
  assert.ok(qualityNotice(media, [{ height: 720 }]));
  assert.equal(media.quality_height, 1080);
  assert.equal(qualityNotice({ ...media, mode: 'audio' }, []), '');
});
test('WebM rejects incompatible codecs but audio-only ignores video settings', () => {
  assert.ok(mediaError({ ...DEFAULT_MEDIA, video_format: 'webm' }));
  assert.equal(mediaError({ ...DEFAULT_MEDIA, video_format: 'webm', video_codec: 'vp9', audio_codec_in_video: 'opus' }), '');
  assert.equal(mediaError({ ...DEFAULT_MEDIA, video_format: 'webm', mode: 'audio' }), '');
});
test('compatibility preset remains distinct from free custom settings', () => {
  assert.equal(DEFAULT_MEDIA.video_profile, 'compatibility');
  assert.equal(COMPATIBILITY_PRESET.video_fps, '30');
  const custom = normalizeMedia({ video_codec: 'h265', video_format: 'mkv', video_fps: '60', audio_codec_in_video: 'flac' });
  assert.equal(custom.video_profile, 'custom');
  assert.match(mediaSummary(custom), /H\.265.*FLAC.*60 FPS/);
});
test('compatibility preset accepts a source resolution below 1080p', () => {
  assert.equal(qualityNotice(DEFAULT_MEDIA, [{ height: 720, fps: 30 }]), '');
});
