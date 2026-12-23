import React from 'react';
import { CheckCircle2, Folder, Play, PlusCircle, Sparkles } from 'lucide-react';

export default function CompleteCard({ downloadResult, onReset }) {
  const filePath = downloadResult?.file_path || '';
  const outputDir = downloadResult?.output_dir || '';
  const title = downloadResult?.title || 'Download concluído com sucesso!';

  const handleOpenFile = () => {
    if (filePath && window.api?.openFile) {
      window.api.openFile(filePath);
    }
  };

  const handleOpenFolder = () => {
    if (outputDir && window.api?.openFolder) {
      window.api.openFolder(outputDir);
    }
  };

  return (
    <div className="glass-panel complete-card">
      <div className="complete-icon-box">
        <CheckCircle2 size={32} />
      </div>

      <div>
        <h2 className="complete-title">Download Finalizado!</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: '4px' }}>
          O arquivo foi baixado e processado com sucesso.
        </p>
      </div>

      {filePath && (
        <div className="complete-file-info" title={filePath}>
          {filePath}
        </div>
      )}

      <div className="complete-actions">
        {filePath && (
          <button type="button" className="btn-secondary" onClick={handleOpenFile}>
            <Play size={14} />
            <span>Abrir Arquivo</span>
          </button>
        )}

        {outputDir && (
          <button type="button" className="btn-secondary" onClick={handleOpenFolder}>
            <Folder size={14} />
            <span>Abrir Pasta</span>
          </button>
        )}

        <button type="button" className="btn-primary" onClick={onReset}>
          <PlusCircle size={15} />
          <span>Baixar Outro Vídeo</span>
        </button>
      </div>
    </div>
  );
}
