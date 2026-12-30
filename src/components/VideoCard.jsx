import React from 'react';
import { Film } from 'lucide-react';
import { SiteBadge } from './UrlInput';

function formatViews(views) {
  if (views == null) return null;
  if (views >= 1e9) return `${(views / 1e9).toFixed(1)}B views`;
  if (views >= 1e6) return `${(views / 1e6).toFixed(1)}M views`;
  if (views >= 1e3) return `${(views / 1e3).toFixed(1)}K views`;
  return `${views} views`;
}

// Prévia compacta, igual ao Android: miniatura pequena, título e informações.
export default function VideoCard({ videoInfo, site }) {
  if (!videoInfo) return null;
  const { title, thumbnail, duration_formatted, author, view_count, estimated_size_mb, audio_only } = videoInfo;
  const meta = [author, formatViews(view_count),
    estimated_size_mb ? `cerca de ${estimated_size_mb >= 1024 ? (estimated_size_mb / 1024).toFixed(1) + ' GB' : Math.round(estimated_size_mb) + ' MB'}` : null,
  ].filter(Boolean).join(' · ');
  return (
    <div className="glass-panel video-preview-card">
      {thumbnail ? (
        <div className="thumbnail-container">
          <img src={thumbnail} alt="" className="thumbnail-img" />
          {duration_formatted && duration_formatted !== '00:00' && (
            <span className="duration-badge">{duration_formatted}</span>
          )}
        </div>
      ) : (
        <div className="thumbnail-container thumbnail-empty"><Film size={26} /></div>
      )}
      <div className="video-info-content">
        <SiteBadge site={site} />
        <h2 className="video-title" title={title}>{title}</h2>
        {meta && <p className="video-meta">{meta}</p>}
        {audio_only && <p className="settings-help">Este site só tem áudio — o botão de vídeo baixa o áudio 🌙</p>}
      </div>
    </div>
  );
}
