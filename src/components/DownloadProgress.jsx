import React from 'react';

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
}
function formatSpeed(b) {
  if (!b || b <= 0) return '-- MB/s';
  return b >= 1048576 ? `${(b / 1048576).toFixed(2)} MB/s` : `${(b / 1024).toFixed(0)} KB/s`;
}
function formatEta(s) {
  if (!s || s <= 0) return '--:--';
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}
function formatMediaTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

// Área de status fixa: uma etapa amigável por vez, barra dourada, cancelar
// e detalhes técnicos recolhidos — igual ao Android.
export default function DownloadProgress({ progress, stage, onCancel, isCancelling, techDetails }) {
  const isConverting = progress?.phase === 'conversion';
  const rawPercent = isConverting ? progress?.conversion_percent : progress?.percent;
  const percent = Math.min(Math.max(rawPercent || 0, 0), 100);
  return (
    <div className="glass-panel progress-card">
      <div className="progress-header">
        <span className="progress-stage">{stage || progress?.message || 'Preparando o download…'}</span>
        <span className="progress-percent">{percent.toFixed(0)}%</span>
      </div>
      <div className="progress-bar-track">
        <div className="progress-bar-fill" style={{ width: `${percent}%` }} />
      </div>
      <div className="progress-detail-line">
        {isConverting
          ? `${formatMediaTime(progress?.conversion_seconds)} / ${formatMediaTime(progress?.conversion_duration)}`
          : `${formatBytes(progress?.downloaded_bytes)}${progress?.total_bytes > 0 ? ` de ${formatBytes(progress.total_bytes)}` : ''} · ${formatSpeed(progress?.speed_bytes_sec)} · faltam ${formatEta(progress?.eta_seconds)}`}
      </div>
      <button type="button" className="btn-cancel" onClick={onCancel} disabled={isCancelling}>
        {isCancelling ? 'Cancelando...' : 'Cancelar'}
      </button>
      <details className="tech-details">
        <summary>Ver detalhes técnicos</summary>
        <div className="progress-details-grid">
          <div className="progress-stat-col">
            <span className="stat-label">{isConverting ? 'Velocidade do encoder' : 'Velocidade'}</span>
            <span className="stat-value">{isConverting ? (progress?.conversion_speed || '--') : formatSpeed(progress?.speed_bytes_sec)}</span>
          </div>
          <div className="progress-stat-col">
            <span className="stat-label">Progresso</span>
            <span className="stat-value">{percent.toFixed(1)}%</span>
          </div>
          <div className="progress-stat-col">
            <span className="stat-label">Tempo restante</span>
            <span className="stat-value">{formatEta(progress?.eta_seconds)}</span>
          </div>
        </div>
        {techDetails && <pre className="tech-details-pre">{techDetails}</pre>}
      </details>
    </div>
  );
}
