import React from 'react';
import { COMPATIBILITY_PRESET, mediaError } from '../preferences';
function Field({ label, value, onChange, children }) {
  return <label className="settings-field"><span>{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{children}</select></label>;
}
export default function FormatSelector({ media, setMedia, qualities, notice, tab }) {
  const customFields = new Set(['quality_height', 'video_format', 'video_codec', 'video_fps', 'audio_codec_in_video']);
  const set = (key, value) => setMedia(previous => ({ ...previous, [key]: value, ...(customFields.has(key) ? { video_profile: 'custom' } : {}) }));
  const error = mediaError(media);
  const resolutions = qualities || [4320, 2160, 1440, 1080, 720, 480, 360].map(height => ({ height, label: `${height}p` }));
  return <>
    {!tab && <div className="settings-group"><h3>O que deseja baixar?</h3><div className="settings-choice-row">
      <button type="button" className={`format-chip ${media.mode === 'video' ? 'selected' : ''}`} aria-pressed={media.mode === 'video'} onClick={() => set('mode', 'video')}>Vídeo com áudio</button>
      <button type="button" className={`format-chip ${media.mode === 'audio' ? 'selected' : ''}`} aria-pressed={media.mode === 'audio'} onClick={() => set('mode', 'audio')}>Somente áudio</button>
    </div></div>}
    {(tab ? tab === 'video' : media.mode === 'video') ? <>
      <div className={`compatibility-card ${media.video_profile === 'compatibility' ? 'selected' : ''}`}><div><h3>Maior compatibilidade</h3><p>MP4 + H.264 + AAC, até 1080p e até 30 FPS. Recomendado para TVs e aparelhos antigos; os limites variam por modelo.</p></div><button type="button" className="btn-secondary" aria-pressed={media.video_profile === 'compatibility'} onClick={() => setMedia(previous => ({ ...previous, ...COMPATIBILITY_PRESET, mode: 'video' }))}>{media.video_profile === 'compatibility' ? 'Preset em uso' : 'Usar este preset'}</button></div>
      <div className="settings-group"><h3>Configuração personalizada</h3><p className="settings-help">Escolha livremente cada característica do arquivo. Combinações de alta resolução e FPS podem gerar arquivos grandes e demorar mais para converter.</p></div>
      <div className="settings-grid">
        <Field label="Resolução" value={media.quality_height ?? ''} onChange={v => set('quality_height', v ? Number(v) : null)}>
          <option value="">Melhor disponível</option>
          {media.quality_height && !resolutions.some(q => q.height === media.quality_height) && <option value={media.quality_height}>{media.quality_height}p — indisponível</option>}
          {resolutions.map(q => <option key={q.height} value={q.height}>{q.label}{q.fps ? ` · até ${Math.round(q.fps)} FPS` : ''}</option>)}
        </Field>
        <Field label="Formato do arquivo" value={media.video_format} onChange={v => set('video_format', v)}><option value="mp4">MP4</option><option value="mkv">MKV</option><option value="webm">WebM</option></Field>
        <Field label="Codec de vídeo" value={media.video_codec} onChange={v => set('video_codec', v)}><option value="auto">Original</option><option value="h264">H.264 / AVC</option><option value="h265">H.265 / HEVC</option><option value="av1">AV1</option><option value="vp9">VP9</option></Field>
        <Field label="Taxa de quadros" value={media.video_fps} onChange={v => set('video_fps', v)}><option value="original">FPS original</option>{['24', '25', '30', '50', '60'].map(v => <option key={v} value={v}>{v} FPS</option>)}</Field>
        <Field label="Áudio do vídeo" value={media.audio_codec_in_video} onChange={v => set('audio_codec_in_video', v)}><option value="auto">Original</option><option value="aac">AAC — 192 kbps</option><option value="mp3">MP3 — 320 kbps</option><option value="opus">Opus — 160 kbps</option><option value="flac">FLAC — sem perdas</option></Field>
      </div><p className="settings-help">Codecs específicos podem exigir conversão e levar mais tempo. Em WebM, o modo original seleciona apenas faixas compatíveis.</p>
    </> : <div className="settings-grid">
      <Field label="Formato de áudio" value={media.audio_format} onChange={v => set('audio_format', v)}>{['mp3', 'aac', 'm4a', 'flac', 'wav', 'opus'].map(v => <option key={v} value={v}>{v.toUpperCase()}</option>)}</Field>
      {!['flac', 'wav'].includes(media.audio_format) && <Field label="Taxa de bits" value={media.audio_bitrate} onChange={v => set('audio_bitrate', v)}>{['128', '192', '256', '320'].map(v => <option key={v} value={v}>{v} kbps</option>)}</Field>}
      <p className="settings-help">Converter para FLAC ou WAV não recupera qualidade perdida no áudio de origem.</p>
    </div>}
    {(error || notice) && <p className="settings-notice" role="alert">{error || notice}</p>}
  </>;
}
