export const STORAGE_KEY = 'ytdownloader_preferences_v1';
export const COMPATIBILITY_PRESET = { video_profile: 'compatibility', quality_height: 1080, video_format: 'mp4', video_codec: 'h264', video_fps: '30', audio_codec_in_video: 'aac' };
export const DEFAULT_MEDIA = { mode: 'video', ...COMPATIBILITY_PRESET, audio_format: 'mp3', audio_bitrate: '192' };
export const DEFAULT_AUTH = { mode: 'none', browser: 'chrome', cookie_file: '' };
export function normalizeMedia(value = {}) {
  const result = { ...DEFAULT_MEDIA };
  const choices = { mode: ['video', 'audio'], video_profile: ['compatibility', 'custom'], video_format: ['mp4', 'mkv', 'webm'], video_codec: ['auto', 'h264', 'h265', 'av1', 'vp9'], video_fps: ['original', '24', '25', '30', '50', '60'], audio_codec_in_video: ['auto', 'aac', 'mp3', 'opus', 'flac'], audio_format: ['mp3', 'aac', 'm4a', 'flac', 'wav', 'opus'], audio_bitrate: ['128', '192', '256', '320'] };
  for (const [key, values] of Object.entries(choices)) if (values.includes(value?.[key])) result[key] = value[key];
  if (value?.quality_height === null || (Number.isInteger(value?.quality_height) && value.quality_height >= 144 && value.quality_height <= 8640)) result.quality_height = value.quality_height;
  if (!['compatibility', 'custom'].includes(value?.video_profile)) {
    const fields = ['quality_height', 'video_format', 'video_codec', 'video_fps', 'audio_codec_in_video'];
    result.video_profile = fields.every(key => result[key] === COMPATIBILITY_PRESET[key]) ? 'compatibility' : 'custom';
  }
  return result;
}
export function mediaError(media) {
  return media.mode === 'video' && media.video_format === 'webm' && (!['auto', 'vp9', 'av1'].includes(media.video_codec) || !['auto', 'opus'].includes(media.audio_codec_in_video)) ? 'WebM aceita vídeo VP9 ou AV1 e áudio Opus. Escolha esses codecs ou use MP4/MKV.' : '';
}
export function readPreferences() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    const auth = value?.auth || {};
    const legacy = normalizeMedia(value?.media);
    return { media: legacy,
      // Configurações salvas separadas, como no Android: cada botão usa a sua.
      videoMedia: { ...normalizeMedia(value?.videoMedia || legacy), mode: 'video' },
      audioMedia: { ...normalizeMedia(value?.audioMedia || legacy), mode: 'audio' },
      auth: {
      mode: ['none', 'file', 'browser'].includes(auth.mode) ? auth.mode : 'none',
      browser: ['chrome', 'edge', 'firefox', 'brave', 'opera', 'vivaldi', 'chromium', 'safari'].includes(auth.browser) ? auth.browser : 'chrome',
      cookie_file: typeof auth.cookie_file === 'string' ? auth.cookie_file : '',
    }, directory: typeof value?.directory === 'string' ? value.directory : localStorage.getItem('ytdownloader_dir') || '' };
  } catch { return { media: { ...DEFAULT_MEDIA }, videoMedia: { ...DEFAULT_MEDIA, mode: 'video' }, audioMedia: { ...DEFAULT_MEDIA, mode: 'audio' }, auth: { ...DEFAULT_AUTH }, directory: '' }; }
}
export function authPayload(auth) { return { browser: auth.mode === 'browser' ? auth.browser : null, cookie_file: auth.mode === 'file' ? auth.cookie_file : null }; }
export function qualityNotice(media, qualities) {
  if (media.mode !== 'video' || media.video_profile === 'compatibility' || !media.quality_height || qualities.some(q => q.height === media.quality_height)) return '';
  return `Sua preferência de ${media.quality_height}p não está disponível neste vídeo. Abra as configurações de mídia e escolha uma resolução para este download.`;
}
export function mediaSummary(media) {
  if (media.mode === 'audio') return `${media.audio_format.toUpperCase()}${['flac', 'wav'].includes(media.audio_format) ? '' : ` · ${media.audio_bitrate} kbps`}`;
  const codecs = { auto: 'codec original', h264: 'H.264', h265: 'H.265', av1: 'AV1', vp9: 'VP9' };
  const resolution = media.video_profile === 'compatibility' ? 'até 1080p' : (media.quality_height ? `${media.quality_height}p` : 'melhor resolução');
  const fps = media.video_profile === 'compatibility' ? 'até 30 FPS' : (media.video_fps === 'original' ? 'FPS original' : `${media.video_fps} FPS`);
  return `${media.video_format.toUpperCase()} · ${codecs[media.video_codec]} · ${media.audio_codec_in_video === 'auto' ? 'áudio original' : media.audio_codec_in_video.toUpperCase()} · ${resolution} · ${fps}`;
}
