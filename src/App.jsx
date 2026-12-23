import React, { useState, useEffect, useRef } from 'react';
import Header from './components/Header';
import UrlInput from './components/UrlInput';
import CookieSettings from './components/CookieSettings';
import VideoCard from './components/VideoCard';
import FormatSelector from './components/FormatSelector';
import DestinationSelector from './components/DestinationSelector';
import DownloadProgress from './components/DownloadProgress';
import CompleteCard from './components/CompleteCard';
import ErrorBanner from './components/ErrorBanner';
import SettingsDialog from './components/SettingsDialog';
import { Settings, SlidersHorizontal, ArrowDownToLine } from 'lucide-react';
import { STORAGE_KEY, readPreferences, authPayload, qualityNotice, mediaSummary, mediaError } from './preferences';
export default function App() {
  const [preferences, setPreferences] = useState(readPreferences);
  const [media, setMedia] = useState(() => preferences.media);
  const [appState, setAppState] = useState('idle');
  const [videoInfo, setVideoInfo] = useState(null);
  const [progress, setProgress] = useState(null);
  const [downloadResult, setDownloadResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [draftMedia, setDraftMedia] = useState(media);
  const [draftAuth, setDraftAuth] = useState(preferences.auth);
  const [remember, setRemember] = useState(true);
  const [dialogError, setDialogError] = useState('');
  const [appVersion, setAppVersion] = useState('');
  const [capabilities, setCapabilities] = useState(null);
  const [conversion, setConversion] = useState(null);
  const cancelling = useRef(false);
  const busy = appState === 'analyzing' || appState === 'downloading';
  const notice = videoInfo ? qualityNotice(media, videoInfo.qualities) : '';
  const invalid = mediaError(media) || notice;
  useEffect(() => {
    if (!preferences.directory) window.api?.getDefaultDownloadDir().then(directory => setPreferences(p => ({ ...p, directory: p.directory || directory })));
    window.api?.getAppVersion?.().then(setAppVersion).catch(() => {});
    window.api?.getCapabilities?.().then(result => {
      if (result?.success) setCapabilities(result.data);
      else setCapabilities({ strategy: 'cpu', label: 'CPU', hardware_accelerated: false });
    }).catch(() => setCapabilities({ strategy: 'cpu', label: 'CPU', hardware_accelerated: false }));
    return window.api?.onProgress(data => {
      if (cancelling.current) return;
      setProgress(data);
      if (data?.conversion_strategy) setConversion({
        strategy: data.conversion_strategy,
        label: data.conversion_label,
        fallback: !!data.fallback,
      });
    });
  }, []);
  function persist(next) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setPreferences(next); return true; }
    catch { setDialogError('Não foi possível salvar suas preferências neste computador.'); return false; }
  }
  function openDialog(name) {
    setDraftMedia({ ...media }); setDraftAuth({ ...preferences.auth }); setRemember(true); setDialogError(''); setDialog(name);
  }
  async function saveDialog() {
    if (dialog === 'media') {
      if (mediaError(draftMedia) || (videoInfo && qualityNotice(draftMedia, videoInfo.qualities))) return;
      if (remember && !persist({ ...preferences, media: draftMedia })) return;
      setMedia(draftMedia);
    } else {
      try {
        if (draftAuth.mode === 'file' && (!draftAuth.cookie_file || !await window.api.fileExists(draftAuth.cookie_file))) { setDialogError('Selecione um arquivo de cookies existente.'); return; }
      } catch { setDialogError('Não foi possível verificar o arquivo de cookies.'); return; }
      if (!persist({ ...preferences, auth: draftAuth })) return;
      setVideoInfo(null); setAppState('idle'); setErrorMsg('');
    }
    setDialog(null);
  }
  async function handleAnalyze(url) {
    setErrorMsg(''); setVideoInfo(null); setAppState('analyzing'); setProgress(null); setConversion(null); setDownloadResult(null); setMedia({ ...preferences.media });
    try {
      if (!window.api?.analyzeUrl) throw new Error('Abra o aplicativo desktop para analisar e baixar vídeos.');
      const res = await window.api.analyzeUrl({ url, ...authPayload(preferences.auth) });
      if (!res?.success) throw new Error(res?.error || 'Não foi possível analisar o vídeo.');
      setVideoInfo(res.data); setAppState('ready');
    } catch (error) { setErrorMsg(error.message); setAppState('idle'); }
  }
  async function startDownload() {
    if (!videoInfo || !preferences.directory || invalid || busy) return;
    cancelling.current = false; setErrorMsg(''); setConversion(null); setAppState('downloading');
    setProgress({ percent: 0, status: 'downloading', message: 'Conectando ao YouTube...' });
    try {
      const res = await window.api.downloadMedia({ url: videoInfo.url, output_dir: preferences.directory, ...media, ...authPayload(preferences.auth) });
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
  return <div className="app-container"><Header version={appVersion} capabilities={capabilities} conversion={conversion} isConverting={appState === 'downloading'} /><main className="main-content">
    <div className="app-toolbar"><span className="settings-help">{preferences.auth.mode === 'none' ? 'Pronto para baixar · sem cookies' : 'Autenticação personalizada ativa'}</span><button className="btn-secondary" onClick={() => openDialog('app')} disabled={busy}><Settings size={16} />Configurações</button></div>
    <ErrorBanner error={errorMsg} onDismiss={() => setErrorMsg('')} />
    <UrlInput onAnalyze={handleAnalyze} isAnalyzing={appState === 'analyzing'} disabled={appState === 'downloading'} />
    {appState === 'downloading' && <DownloadProgress progress={progress} mode={media.mode} onCancel={cancelDownload} isCancelling={isCancelling} />}
    {appState === 'completed' && <CompleteCard downloadResult={downloadResult} onReset={() => { setAppState('idle'); setVideoInfo(null); setErrorMsg(''); }} />}
    {(appState === 'ready' || appState === 'downloading') && videoInfo && <VideoCard videoInfo={videoInfo} />}
    {appState !== 'completed' && <section className="glass-panel download-settings">
      <div className="download-summary"><div><h2>{media.mode === 'audio' ? 'Somente áudio' : 'Vídeo com áudio'}</h2><p>{mediaSummary(media)}</p></div><button className="btn-secondary" onClick={() => openDialog('media')} disabled={busy}><SlidersHorizontal size={16} />Configurações de mídia</button></div>
      {invalid && <p className="settings-notice" role="alert">{invalid}</p>}
      <DestinationSelector destinationDir={preferences.directory} onSelectDir={directory => { if (!persist({ ...preferences, directory })) setErrorMsg('Não foi possível salvar a pasta de destino.'); }} disabled={busy} />
      {appState === 'ready' ? <button className="btn-primary btn-download-action" onClick={startDownload} disabled={!!invalid || !preferences.directory}><ArrowDownToLine size={20} />{media.mode === 'audio' ? 'Baixar áudio' : 'Baixar vídeo'}</button> : appState === 'idle' && <p className="settings-help">Analise um link para conferir o vídeo e iniciar o download.</p>}
    </section>}
  </main>
  {dialog && <SettingsDialog title={dialog === 'media' ? 'Configurações de mídia' : 'Configurações do aplicativo'} description={dialog === 'media' ? 'Escolha como o arquivo será salvo no seu computador.' : 'Ajuste a autenticação somente quando precisar.'} onClose={() => setDialog(null)} onSave={saveDialog} invalid={dialog === 'media' && !!(mediaError(draftMedia) || (videoInfo && qualityNotice(draftMedia, videoInfo.qualities)))}>
    {dialog === 'media' ? <><FormatSelector media={draftMedia} setMedia={setDraftMedia} qualities={videoInfo?.qualities} notice={videoInfo ? qualityNotice(draftMedia, videoInfo.qualities) : ''} /><label className="remember-choice"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />Usar estas preferências nos próximos downloads</label>{!remember && <p className="settings-help">As alterações valem apenas para o vídeo atual.</p>}</> : <CookieSettings auth={draftAuth} setAuth={setDraftAuth} />}
    {dialogError && <p role="alert" className="settings-notice">{dialogError}</p>}
  </SettingsDialog>}
  </div>;
}
