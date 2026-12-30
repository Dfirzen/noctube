import React, { useState, useEffect, useRef } from 'react';
import Header from './components/Header';
import Starfield from './components/Starfield';
import UrlInput from './components/UrlInput';
import CookieSettings from './components/CookieSettings';
import VideoCard from './components/VideoCard';
import FormatSelector from './components/FormatSelector';
import DestinationSelector from './components/DestinationSelector';
import DownloadProgress from './components/DownloadProgress';
import CompleteCard from './components/CompleteCard';
import ErrorBanner from './components/ErrorBanner';
import SettingsDialog from './components/SettingsDialog';
import { Settings, SlidersHorizontal, Film, Music, RefreshCw } from 'lucide-react';
import { STORAGE_KEY, readPreferences, authPayload, qualityNotice, mediaSummary, mediaError } from './preferences';
import { siteFromUrl, extractUrl, dePhrase } from './siteInfo';

// Jornada sincronizada com o Android: colar link (selinho do site),
// Baixar vídeo / Baixar áudio com configurações salvas, Configurar formato
// em abas, prévia compacta e status fixo com uma etapa por vez.
export default function App() {
  const [preferences, setPreferences] = useState(readPreferences);
  const [url, setUrl] = useState('');
  const [appState, setAppState] = useState('idle');
  const [videoInfo, setVideoInfo] = useState(null);
  const [progress, setProgress] = useState(null);
  const [downloadResult, setDownloadResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [formatTab, setFormatTab] = useState('video');
  const [draftVideo, setDraftVideo] = useState(preferences.videoMedia);
  const [draftAudio, setDraftAudio] = useState(preferences.audioMedia);
  const [draftAuth, setDraftAuth] = useState(preferences.auth);
  const [dialogError, setDialogError] = useState('');
  const [appVersion, setAppVersion] = useState('');
  const [capabilities, setCapabilities] = useState(null);
  const [conversion, setConversion] = useState(null);
  const [activeMode, setActiveMode] = useState('video');
  const [updateInfo, setUpdateInfo] = useState(null);
  const [updateNotice, setUpdateNotice] = useState('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState(null);
  const cancelling = useRef(false);
  const busy = appState === 'analyzing' || appState === 'downloading';
  const site = siteFromUrl(videoInfo?.url || url);
  const videoInvalid = mediaError(preferences.videoMedia) ||
    (videoInfo ? qualityNotice(preferences.videoMedia, videoInfo.qualities || []) : '');
  useEffect(() => {
    if (!preferences.directory) window.api?.getDefaultDownloadDir().then(directory => setPreferences(p => ({ ...p, directory: p.directory || directory })));
    window.api?.getAppVersion?.().then(setAppVersion).catch(() => {});
    window.api?.getCapabilities?.().then(result => {
      if (result?.success) setCapabilities(result.data);
      else setCapabilities({ strategy: 'cpu', label: 'CPU', hardware_accelerated: false });
    }).catch(() => setCapabilities({ strategy: 'cpu', label: 'CPU', hardware_accelerated: false }));
    // Consulta silenciosa de atualização (1x/dia no processo principal).
    window.api?.checkForUpdate?.().then(info => { if (info) setUpdateInfo(info); }).catch(() => {});
    const offUpdateProgress = window.api?.onUpdateProgress?.(percent => setUpdateProgress(percent));
    const offProgress = window.api?.onProgress(data => {
      if (cancelling.current) return;
      setProgress(data);
      if (data?.conversion_strategy) setConversion({
        strategy: data.conversion_strategy,
        label: data.conversion_label,
        fallback: !!data.fallback,
      });
    });
    return () => { offProgress?.(); offUpdateProgress?.(); };
  }, []);
  function persist(next) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setPreferences(next); return true; }
    catch { setDialogError('Não foi possível salvar suas preferências neste computador.'); return false; }
  }
  function openDialog(name) {
    setDraftVideo({ ...preferences.videoMedia }); setDraftAudio({ ...preferences.audioMedia });
    setDraftAuth({ ...preferences.auth }); setDialogError(''); setDialog(name);
  }
  async function saveDialog() {
    if (dialog === 'media') {
      if (mediaError(draftVideo)) return;
      if (!persist({ ...preferences, videoMedia: draftVideo, audioMedia: draftAudio, media: draftVideo })) return;
    } else {
      try {
        if (draftAuth.mode === 'file' && (!draftAuth.cookie_file || !await window.api.fileExists(draftAuth.cookie_file))) { setDialogError('Selecione um arquivo de cookies existente.'); return; }
      } catch { setDialogError('Não foi possível verificar o arquivo de cookies.'); return; }
      if (!persist({ ...preferences, auth: draftAuth })) return;
      setVideoInfo(null); setAppState('idle'); setErrorMsg('');
    }
    setDialog(null);
  }
  async function handleAnalyze(rawUrl) {
    const clean = extractUrl(rawUrl) || rawUrl;
    setErrorMsg(''); setVideoInfo(null); setAppState('analyzing'); setProgress(null); setConversion(null); setDownloadResult(null);
    try {
      if (!window.api?.analyzeUrl) throw new Error('Abra o aplicativo desktop para analisar e baixar.');
      const res = await window.api.analyzeUrl({ url: clean, ...authPayload(preferences.auth) });
      if (!res?.success) throw new Error(res?.error || 'Não foi possível analisar o link.');
      setVideoInfo(res.data); setAppState('ready');
    } catch (error) { setErrorMsg(error.message); setAppState('idle'); }
  }
  async function startDownload(mode) {
    if (!videoInfo || !preferences.directory || busy) return;
    // Site só de áudio: o botão de vídeo baixa o áudio, sem erro (como no Android).
    const effectiveMode = mode === 'video' && videoInfo.audio_only ? 'audio' : mode;
    if (effectiveMode === 'video' && videoInvalid) { setErrorMsg(videoInvalid); return; }
    const media = effectiveMode === 'video' ? preferences.videoMedia : preferences.audioMedia;
    setActiveMode(effectiveMode);
    cancelling.current = false; setErrorMsg(''); setConversion(null); setAppState('downloading');
    setProgress({ percent: 0, status: 'downloading', message: 'Preparando o download…' });
    try {
      const res = await window.api.downloadMedia({ url: videoInfo.url, output_dir: preferences.directory, ...media, mode: effectiveMode, ...authPayload(preferences.auth) });
      if (cancelling.current || res?.code === 'CANCELLED') { setAppState('ready'); return; }
      if (!res?.success) throw new Error(res?.error || 'Não foi possível concluir o download.');
      setDownloadResult(res.data); setAppState('completed');
    } catch (error) { if (!cancelling.current) setErrorMsg(error.message); setAppState('ready'); }
    finally { setIsCancelling(false); }
  }
  async function cancelDownload() {
    cancelling.current = true; setIsCancelling(true);
    try { await window.api.cancelDownload(); }
    catch { cancelling.current = false; setIsCancelling(false); setErrorMsg('Não foi possível cancelar. Aguarde o processo terminar.'); }
  }

  async function checkUpdateManually() {
    if (checkingUpdate || updateProgress !== null) return;
    setCheckingUpdate(true); setUpdateNotice('');
    try {
      const result = await window.api.checkForUpdateNow();
      if (result?.status === 'available') setUpdateInfo(result.info);
      else if (result?.status === 'up-to-date') setUpdateNotice('Você já está na versão mais recente 🌙');
      else setUpdateNotice('Não consegui verificar agora — pode ser a internet, ou ainda não há uma versão publicada para baixar. Tenta de novo daqui a pouco.');
    } catch {
      setUpdateNotice('Não consegui verificar agora, tenta de novo daqui a pouco.');
    } finally { setCheckingUpdate(false); }
  }
  async function downloadUpdate() {
    if (!updateInfo || updateProgress !== null) return;
    setUpdateProgress(-1); setUpdateNotice('');
    try {
      const result = await window.api.downloadUpdate();
      if (result?.success) {
        setUpdateNotice('Download pronto! É só concluir a instalação 🌙');
        setUpdateInfo(null);
      } else {
        setUpdateNotice('Não consegui baixar a atualização agora. Confira a internet e toque em Atualizar de novo.');
      }
    } catch {
      setUpdateNotice('Não consegui baixar a atualização agora. Confira a internet e toque em Atualizar de novo.');
    } finally { setUpdateProgress(null); }
  }
  function dismissUpdate() {
    window.api?.dismissUpdate?.(updateInfo?.tag).catch(() => {});
    setUpdateInfo(null);
  }
  const stage = appState === 'analyzing'
    ? `Analisando o link ${dePhrase(site)}…`
    : progress?.phase === 'conversion' ? 'Convertendo com carinho…'
    : progress?.message || 'Baixando sob a luz da lua…';
  return <div className="app-container">
    <Starfield />
    <Header version={appVersion} capabilities={capabilities} conversion={conversion} isConverting={appState === 'downloading'} />
    <main className="main-content">
    <div className="app-toolbar"><span className="settings-help">{preferences.auth.mode === 'none' ? 'Pronto para baixar · sem cookies' : 'Autenticação personalizada ativa'}</span><div className="toolbar-actions"><button className="btn-update" onClick={checkUpdateManually} disabled={checkingUpdate}><RefreshCw size={15} className={checkingUpdate ? 'spinning' : undefined} />{checkingUpdate ? 'Verificando atualizações…' : `Noctube v${appVersion || '…'} · Verificar atualizações`}</button><button className="btn-secondary" onClick={() => openDialog('app')} disabled={busy}><Settings size={16} />Configurações</button></div></div>
    {updateInfo && <section className="glass-panel update-banner">
      <div className="update-banner-text">
        <strong>Nova versão do Noctube disponível 🌙</strong>
        <span>Versão {updateInfo.version} (você está na {appVersion}){updateInfo.assetSize > 0 ? ` · cerca de ${Math.round(updateInfo.assetSize / 1048576)} MB` : ''}{updateProgress !== null ? (updateProgress >= 0 ? ` · baixando… ${updateProgress}%` : ' · baixando…') : ''}</span>
        {updateProgress !== null && <div className="progress-bar-track"><div className={`progress-bar-fill ${updateProgress < 0 ? 'indeterminate' : ''}`} style={updateProgress >= 0 ? { width: `${updateProgress}%` } : undefined} /></div>}
      </div>
      <div className="update-banner-actions">
        <button className="btn-primary" onClick={downloadUpdate} disabled={updateProgress !== null}>Atualizar</button>
        <button className="btn-secondary" onClick={dismissUpdate} disabled={updateProgress !== null}>Depois</button>
      </div>
    </section>}
    {updateNotice && <p className="update-notice" role="status">{updateNotice}</p>}
    <ErrorBanner error={errorMsg} onDismiss={() => setErrorMsg('')} />
    <UrlInput url={url} setUrl={setUrl} onAnalyze={handleAnalyze} isAnalyzing={appState === 'analyzing'} disabled={appState === 'downloading'} />
    {(appState === 'ready' || appState === 'downloading') && videoInfo && <VideoCard videoInfo={videoInfo} site={site} />}
    {appState === 'analyzing' && <section className="glass-panel progress-card"><div className="progress-header"><span className="progress-stage">{stage}</span></div><div className="progress-bar-track"><div className="progress-bar-fill indeterminate" /></div></section>}
    {appState === 'downloading' && <DownloadProgress progress={progress} stage={stage} onCancel={cancelDownload} isCancelling={isCancelling}
      techDetails={`Site: ${site?.name || 'desconhecido'}\nModo: ${activeMode === 'audio' ? 'áudio' : 'vídeo'}\n${conversion ? `Conversão: ${conversion.label}${conversion.fallback ? ' (fallback CPU)' : ''}` : ''}`} />}
    {appState === 'completed' && <CompleteCard downloadResult={downloadResult} onReset={() => { setAppState('idle'); setVideoInfo(null); setErrorMsg(''); }} />}
    {appState !== 'completed' && <section className="glass-panel download-settings">
      <div className="download-actions">
        <button className="btn-primary btn-download-action" onClick={() => startDownload('video')} disabled={appState !== 'ready' || !preferences.directory}>
          <Film size={20} />Baixar vídeo
        </button>
        <button className="btn-gold btn-download-action" onClick={() => startDownload('audio')} disabled={appState !== 'ready' || !preferences.directory}>
          <Music size={20} />Baixar áudio
        </button>
      </div>
      <p className="config-summary">Vídeo: {mediaSummary(preferences.videoMedia)} · Áudio: {mediaSummary(preferences.audioMedia)}</p>
      {videoInvalid && appState === 'ready' && <p className="settings-notice" role="alert">{videoInvalid}</p>}
      <div className="download-summary">
        <DestinationSelector destinationDir={preferences.directory} onSelectDir={directory => { if (!persist({ ...preferences, directory })) setErrorMsg('Não foi possível salvar a pasta de destino.'); }} disabled={busy} />
        <button className="btn-secondary" onClick={() => openDialog('media')} disabled={busy}><SlidersHorizontal size={16} />Configurar formato</button>
      </div>
      {appState === 'idle' && <p className="settings-help">Cole um link e toque em Analisar para conferir a prévia.</p>}
    </section>}
  </main>
  {dialog && <SettingsDialog title={dialog === 'media' ? 'Configurar formato' : 'Configurações do aplicativo'} description={dialog === 'media' ? 'Cada botão usa a configuração salva da sua aba.' : 'Ajuste a autenticação somente quando precisar.'} onClose={() => setDialog(null)} onSave={saveDialog} invalid={dialog === 'media' && !!mediaError(draftVideo)}>
    {dialog === 'media' ? <>
      <div className="format-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={formatTab === 'video'} className={`format-chip ${formatTab === 'video' ? 'selected' : ''}`} onClick={() => setFormatTab('video')}>Vídeo</button>
        <button type="button" role="tab" aria-selected={formatTab === 'audio'} className={`format-chip ${formatTab === 'audio' ? 'selected' : ''}`} onClick={() => setFormatTab('audio')}>Áudio</button>
      </div>
      {formatTab === 'video'
        ? <FormatSelector tab="video" media={draftVideo} setMedia={setDraftVideo} qualities={videoInfo?.qualities} notice={videoInfo ? qualityNotice(draftVideo, videoInfo.qualities || []) : ''} />
        : <FormatSelector tab="audio" media={draftAudio} setMedia={setDraftAudio} qualities={videoInfo?.qualities} notice="" />}
    </> : <CookieSettings auth={draftAuth} setAuth={setDraftAuth} />}
    {dialogError && <p role="alert" className="settings-notice">{dialogError}</p>}
  </SettingsDialog>}
  </div>;
}
