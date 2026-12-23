import React from 'react';
import { Loader2 } from 'lucide-react';

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  return `${mb.toFixed(1)} MB`;
}

function formatSpeed(bytesSec) {
  if (!bytesSec || bytesSec <= 0) return '-- MB/s';
  const mbSec = bytesSec / (1024 * 1024);
  if (mbSec >= 1) {
    return `${mbSec.toFixed(2)} MB/s`;
  }
  const kbSec = bytesSec / 1024;
  return `${kbSec.toFixed(0)} KB/s`;
}

function formatEta(seconds) {
  if (!seconds || seconds <= 0) return '--:--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatMediaTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours > 0
    ? `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
    : `${minutes}:${secs.toString().padStart(2, '0')}`;
}

export default function DownloadProgress({ progress, mode, onCancel, isCancelling }) {
  const isConverting = progress?.phase === 'conversion';
  const rawPercent = isConverting ? progress?.conversion_percent : progress?.percent;
  const percent = Math.min(Math.max(rawPercent || 0, 0), 100);
  const status = progress?.status;
  const isFinishedDownloading = status === 'finished' || percent >= 100;

  return (
    <div className="glass-panel progress-card">
      <div className="progress-header">
        <div className="progress-status-text">
          <Loader2 size={16} className="spinning" color={mode === 'audio' ? '#00d2ff' : '#ff0055'} />
          <span>
            {progress?.message || (isFinishedDownloading
              ? 'Processando arquivo...'
              : 'Baixando dados...')}
          </span>
        </div>
        <div className="progress-percent">{percent.toFixed(1)}%</div>
      </div>

      <div className="progress-bar-track">
        <div
          className={`progress-bar-fill ${mode === 'audio' ? 'audio-mode' : ''}`}
          style={{ width: `${percent}%` }}
        />
      </div>

      <div className="progress-details-grid">
        <div className="progress-stat-col">
          <span className="stat-label">{isConverting ? 'Velocidade do encoder' : 'Velocidade'}</span>
          <span className="stat-value">{isConverting ? (progress?.conversion_speed || '--') : formatSpeed(progress?.speed_bytes_sec)}</span>
        </div>
        <div className="progress-stat-col">
          <span className="stat-label">{isConverting ? 'Tempo convertido' : 'Transferido'}</span>
          <span className="stat-value">{isConverting
            ? `${formatMediaTime(progress?.conversion_seconds)} / ${formatMediaTime(progress?.conversion_duration)}`
            : <>{formatBytes(progress?.downloaded_bytes)}{progress?.total_bytes > 0 && ` / ${formatBytes(progress?.total_bytes)}`}</>}
          </span>
        </div>
        <div className="progress-stat-col">
          <span className="stat-label">Tempo Restante</span>
          <span className="stat-value">{formatEta(progress?.eta_seconds)}</span>
        </div>
      </div>

      <button
        type="button"
        className="btn-cancel"
        onClick={onCancel}
        disabled={isCancelling}
      >
        {isCancelling ? 'Cancelando...' : 'Cancelar Download'}
      </button>
    </div>
  );
}
