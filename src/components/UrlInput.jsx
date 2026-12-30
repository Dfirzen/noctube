import React from 'react';
import { Clipboard, X, Loader2, Link2 } from 'lucide-react';
import { siteFromUrl } from '../siteInfo';

export function SiteBadge({ site }) {
  if (!site) return null;
  return (
    <span className="site-badge" title={site.host || site.name}>
      <span className="site-badge-initial" style={{ background: site.color }}>{site.initial}</span>
      {site.name}
    </span>
  );
}

export default function UrlInput({ url, setUrl, onAnalyze, isAnalyzing, disabled }) {
  const site = siteFromUrl(url);
  async function handlePaste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setUrl(text.trim());
    } catch (err) { console.warn('Clipboard read error:', err); }
  }
  function handleSubmit(e) {
    e?.preventDefault();
    if (url.trim() && !isAnalyzing && !disabled) onAnalyze(url.trim());
  }
  return (
    <section className="glass-panel input-section">
      <label className="input-label" htmlFor="media-url-input">
        Link do vídeo ou áudio
      </label>
      <div className="url-input-container">
        <Link2 size={18} className="url-input-icon" />
        <input
          id="media-url-input"
          type="text"
          className="url-input"
          placeholder="Cole o link de qualquer site…"
          value={url}
          onChange={e => setUrl(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') handleSubmit(e); }}
          disabled={isAnalyzing || disabled}
          autoComplete="off"
          spellCheck="false"
        />
        <div className="input-actions">
          {url ? (
            <button type="button" className="icon-btn" title="Limpar link"
              onClick={() => setUrl('')} disabled={isAnalyzing || disabled}>
              <X size={16} />
            </button>
          ) : (
            <button type="button" className="btn-secondary" title="Colar da área de transferência"
              onClick={handlePaste} disabled={isAnalyzing || disabled}>
              <Clipboard size={16} /><span>Colar</span>
            </button>
          )}
          <button type="button" className="btn-primary" onClick={handleSubmit}
            disabled={!url.trim() || isAnalyzing || disabled}>
            {isAnalyzing
              ? <><Loader2 size={16} className="spinning" /><span>Analisando...</span></>
              : <span>Analisar</span>}
          </button>
        </div>
      </div>
      {site && <div className="site-badge-row"><SiteBadge site={site} />
        {site.audioOnly && <span className="settings-help">Este site só tem áudio 🌙</span>}
      </div>}
    </section>
  );
}
