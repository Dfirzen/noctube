import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

export default function ErrorBanner({ error, onDismiss }) {
  if (!error) return null;

  return (
    <div className="error-card">
      <AlertTriangle size={20} color="#ef4444" style={{ flexShrink: 0, marginTop: '2px' }} />
      <div style={{ flex: 1 }}>
        <div className="error-title">Atenção</div>
        <div className="error-desc">{error}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          className="icon-btn"
          onClick={onDismiss}
          style={{ width: '24px', height: '24px', color: '#fca5a5' }}
          title="Fechar"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}
