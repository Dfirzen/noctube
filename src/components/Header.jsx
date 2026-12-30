import React from 'react';

export function MoonMark({ size = 54 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="moon-mark">
      <defs>
        <linearGradient id="moonGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFE9A8" />
          <stop offset="55%" stopColor="#F5C451" />
          <stop offset="100%" stopColor="#D99A26" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="rgba(245,196,81,0.14)" />
      <path d="M46.5 6.5A25.5 25.5 0 1 0 57.5 45A29 29 0 0 1 46.5 6.5z" fill="url(#moonGold)" />
      <path d="M48 14l1.6 4.4L54 20l-4.4 1.6L48 26l-1.6-4.4L42 20l4.4-1.6z" fill="#FFF6D8" />
      <circle cx="55" cy="34" r="1.8" fill="#FFF6D8" />
    </svg>
  );
}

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
        <MoonMark />
        <div>
          <h1 className="brand-title">Noctube</h1>
          <p className="brand-subtitle">Baixe vídeos e áudios, sob a luz da lua 🌙</p>
        </div>
      </div>
      <div className="badge-version" title={active ? 'Estratégia usada nesta conversão' : 'Aceleração de vídeo detectada neste computador'}>
        <span className={`status-dot status-${strategy || 'loading'}`}></span>
        <span>{version ? `v${version} · ` : ''}{engineLabel}</span>
      </div>
    </header>
  );
}
