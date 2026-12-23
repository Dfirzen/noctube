import React, { useState } from 'react';
import { Search, Clipboard, X, Loader2, PlaySquare } from 'lucide-react';

export default function UrlInput({ onAnalyze, isAnalyzing, disabled }) {
  const [url, setUrl] = useState('');

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
      }
    } catch (err) {
      console.warn('Clipboard read error:', err);
    }
  };

  const handleClear = () => {
    setUrl('');
  };

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (url.trim() && !isAnalyzing && !disabled) {
      onAnalyze(url.trim());
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleSubmit(e);
    }
  };

  return (
    <section className="glass-panel input-section">
      <label className="input-label" htmlFor="youtube-url-input">
        Cole o link do YouTube abaixo para analisar:
      </label>
      <div className="url-input-container">
        <PlaySquare size={18} className="url-input-icon" />
        <input
          id="youtube-url-input"
          type="text"
          className="url-input"
          placeholder="https://www.youtube.com/watch?v=... ou https://youtu.be/..."
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isAnalyzing || disabled}
          autoComplete="off"
          spellCheck="false"
        />
        
        <div className="input-actions">
          {url ? (
            <button
              type="button"
              className="icon-btn"
              title="Limpar link"
              onClick={handleClear}
              disabled={isAnalyzing || disabled}
            >
              <X size={16} />
            </button>
          ) : (
            <button
              type="button"
              className="icon-btn"
              title="Colar da área de transferência"
              onClick={handlePaste}
              disabled={isAnalyzing || disabled}
            >
              <Clipboard size={16} />
            </button>
          )}

          <button
            type="button"
            className="btn-primary"
            onClick={handleSubmit}
            disabled={!url.trim() || isAnalyzing || disabled}
          >
            {isAnalyzing ? (
              <>
                <Loader2 size={16} className="spinning" />
                <span>Analisando...</span>
              </>
            ) : (
              <>
                <Search size={16} />
                <span>Analisar</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
