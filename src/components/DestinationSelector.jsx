import React from 'react';
import { Folder, FolderOpen } from 'lucide-react';

export default function DestinationSelector({ destinationDir, onSelectDir, disabled }) {
  const handleChooseFolder = async () => {
    if (disabled) return;
    try {
      if (window.api?.selectDirectory) {
        const selected = await window.api.selectDirectory(destinationDir);
        if (selected) {
          onSelectDir(selected);
        }
      }
    } catch (err) {
      console.warn('Folder picker error:', err);
    }
  };

  return (
    <div className="destination-box">
      <div className="folder-path-display" title={destinationDir}>
        <Folder size={16} color="#94a3b8" />
        <span>Salvar em: <strong>{destinationDir || 'Pasta Padrão de Downloads'}</strong></span>
      </div>
      <button
        type="button"
        className="btn-secondary"
        onClick={handleChooseFolder}
        disabled={disabled}
      >
        <FolderOpen size={14} />
        <span>Alterar Pasta</span>
      </button>
    </div>
  );
}
