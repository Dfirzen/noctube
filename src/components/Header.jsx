import React from 'react';
import { Download } from 'lucide-react';

export default function Header({ version, capabilities, conversion, isConverting }) {
  const active = isConverting && conversion;
  const strategy = active ? conversion.strategy : capabilities?.strategy;
  let engineLabel = 'Detectando aceleração...';
  if (active) {
    engineLabel = conversion.fallback ? 'CPU · fallback automático'
      : strategy === 'copy' ? 'Cópia direta · sem recodificação'
        : `${conversion.label} em uso`;
  } else if (capabilities) {
    engineLabel = capabilities.hardware_accelerated
      ? `${capabilities.label} disponível`
      : 'Processamento por CPU';
  }
  return (
    <header className="app-header">
      <div className="header-brand">
        <div className="brand-icon-wrapper">
          <Download size={22} color="#ffffff" strokeWidth={2.5} />
        </div>
        <div>
          <h1 className="brand-title">YT Downloader</h1>
          <p className="brand-subtitle">Download de Vídeo & Conversão de Áudio</p>
        </div>
      </div>
      <div className="badge-version" title={active ? 'Estratégia usada nesta conversão' : 'Aceleração de vídeo detectada neste computador'}>
        <span className={`status-dot status-${strategy || 'loading'}`}></span>
        <span>{version ? `v${version} · ` : ''}{engineLabel}</span>
      </div>
    </header>
  );
}
