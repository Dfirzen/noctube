import React from 'react';
import { User, Eye, Calendar, Film } from 'lucide-react';

function formatViews(views) {
  if (!views && views !== 0) return null;
  if (views >= 1_000_000_000) return `${(views / 1_000_000_000).toFixed(1)}B views`;
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M views`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K views`;
  return `${views} views`;
}

function formatDate(dateStr) {
  if (!dateStr || dateStr.length !== 8) return null;
  const year = dateStr.substring(0, 4);
  const month = dateStr.substring(4, 6);
  const day = dateStr.substring(6, 8);
  return `${day}/${month}/${year}`;
}

export default function VideoCard({ videoInfo }) {
  if (!videoInfo) return null;

  const { title, thumbnail, duration_formatted, author, view_count, upload_date } = videoInfo;

  return (
    <div className="glass-panel video-preview-card">
      <div className="thumbnail-container">
        {thumbnail ? (
          <img src={thumbnail} alt={title} className="thumbnail-img" />
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#64748b' }}>
            <Film size={32} />
          </div>
        )}
        {duration_formatted && (
          <span className="duration-badge">{duration_formatted}</span>
        )}
      </div>

      <div className="video-info-content">
        <div>
          <h2 className="video-title" title={title}>{title}</h2>
          <div className="video-channel">
            <User size={14} color="#94a3b8" />
            <span>{author || 'Canal do YouTube'}</span>
          </div>
        </div>

        <div className="video-stats">
          {view_count != null && (
            <div className="stat-item" title={`${view_count.toLocaleString()} visualizações`}>
              <Eye size={13} />
              <span>{formatViews(view_count)}</span>
            </div>
          )}
          {upload_date && (
            <div className="stat-item">
              <Calendar size={13} />
              <span>{formatDate(upload_date)}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
